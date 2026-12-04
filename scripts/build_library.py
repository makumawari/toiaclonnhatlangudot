#!/usr/bin/env python3
"""
Quét sách và dựng site tĩnh vào _site/.

Nguồn sách:
  - books/            (trong repo)
  - _drive/           (thư mục Google Drive, workflow tải về lúc build – không commit)

Chế độ mã hoá (khi có biến môi trường LIBRARY_PASSWORD):
  - Mỗi file sách / ảnh bìa được mã hoá AES-256-GCM, khoá sinh từ mật khẩu bằng PBKDF2-SHA256.
  - Danh sách sách (tên, tác giả…) cũng được mã hoá thành library.enc.
  - Không có file gốc nào, không có tên sách nào được đưa lên trang hay in ra log.

Chạy thử trên máy:
    python3 scripts/build_library.py                          # công khai
    LIBRARY_PASSWORD='mat khau dai' python3 scripts/build_library.py   # mã hoá
    python3 -m http.server -d _site 8000
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOOKS_DIR = ROOT / "books"
DRIVE_DIR = ROOT / "_drive"
OUT = ROOT / "_site"
CACHE_DIR = ROOT / ".cache"
CACHE_FILE = CACHE_DIR / "meta-cache.json"
CACHE_COVERS = CACHE_DIR / "covers"
CONFIG_FILE = ROOT / "library.config.json"

PASSWORD = os.environ.get("LIBRARY_PASSWORD", "")
ENCRYPT = bool(PASSWORD)
SITE_URL = os.environ.get("SITE_URL", "").rstrip("/")
PBKDF2_ITER = 600_000

APP_FILES = ["index.html", "reader.html", "manifest.webmanifest", "sw.js", "404.html"]
APP_DIRS = ["assets", "vendor"]

FORMATS = {
    ".epub": "epub", ".mobi": "mobi", ".prc": "mobi", ".azw": "azw", ".azw3": "azw3", ".kf8": "azw3",
    ".fb2": "fb2", ".fbz": "fb2", ".cbz": "cbz", ".pdf": "pdf",
    ".md": "md", ".markdown": "md", ".txt": "txt",
}
TEXT_FORMATS = {"md", "txt"}
CACHE_VERSION = 2


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def private(name: str) -> str:
    """Ở chế độ mã hoá, không in tên file ra log (log của repo public ai cũng xem được)."""
    return "(ẩn)" if ENCRYPT else name


def sha1_file(p: Path) -> str:
    h = hashlib.sha1()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_json(p: Path, default):
    try:
        return json.loads(p.read_text("utf-8"))
    except Exception:
        return default


def ext_of(name: str):
    n = name.lower()
    return next((e for e in sorted(FORMATS, key=len, reverse=True) if n.endswith(e)), None)


def nice_title_from_filename(p: Path) -> str:
    name = p.name
    e = ext_of(name)
    if e:
        name = name[: -len(e)]
    name = re.sub(r"[_]+", " ", name)
    if " " not in name:
        name = re.sub(r"(?<=\w)-(?=\w)", " ", name)
    name = re.sub(r"\s+", " ", name).strip()
    return name[:1].upper() + name[1:] if name else p.name


# ---------------------------------------------------------------- Mã hoá
class Vault:
    def __init__(self, password: str, salt: bytes):
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        self.salt = salt
        self.key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITER, 32)
        self.aes = AESGCM(self.key)

    def encrypt(self, data: bytes) -> bytes:
        iv = secrets.token_bytes(12)
        return iv + self.aes.encrypt(iv, data, None)

    def decrypt(self, blob: bytes) -> bytes:
        return self.aes.decrypt(blob[:12], blob[12:], None)

    def obscure(self, s: str) -> str:
        """Tên file trên site: không đoán được từ tên sách."""
        return hashlib.sha256(self.key + s.encode("utf-8")).hexdigest()[:20]


def make_salt() -> bytes:
    # Cố định theo repo để khoá không đổi giữa các lần build (thiết bị đã nhớ mật khẩu không bị hỏi lại).
    seed = os.environ.get("VAULT_SALT_SEED") or os.environ.get("GITHUB_REPOSITORY") or "thu-vien-local"
    return hashlib.sha256(("thu-vien-vault-v1:" + seed).encode()).digest()[:16]


def previous_library(vault: Vault | None) -> dict:
    """Đọc library.enc của lần deploy trước để giữ nguyên ngày thêm sách."""
    if not (vault and SITE_URL):
        return {}
    try:
        with urllib.request.urlopen(f"{SITE_URL}/library.enc?{secrets.token_hex(4)}", timeout=20) as r:
            data = json.loads(vault.decrypt(r.read()))
        return {b["id"]: b for b in data.get("books", [])}
    except Exception as e:  # noqa: BLE001
        log(f"  (không đọc được thư viện cũ: {type(e).__name__})")
        return {}


# ---------------------------------------------------------------- Markdown / TXT
FRONT_MATTER = re.compile(r"\A---\s*\n(.*?)\n---\s*\n", re.S)


def text_meta(p: Path, fmt: str) -> dict:
    raw = p.read_text("utf-8", errors="replace")
    meta: dict = {}
    body = raw
    m = FRONT_MATTER.match(raw)
    if m:
        body = raw[m.end():]
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip().lower()] = v.strip().strip("\"'")
    title = meta.get("title")
    if not title and fmt == "md":
        h = re.search(r"^#\s+(.+?)\s*#*\s*$", body, re.M)
        if h:
            title = h.group(1).strip()
    authors = []
    a = meta.get("author") or meta.get("authors")
    if a:
        authors = [x.strip() for x in re.split(r"[,&;]", a.strip("[]")) if x.strip()]
    desc = meta.get("description", "")
    if not desc:
        for para in re.split(r"\n\s*\n", body):
            para = para.strip()
            if para and not para.startswith(("#", "```", "!", "|", "-", "*", ">", "<")):
                desc = re.sub(r"[*_`\[\]]|\(.*?\)", "", para)
                break
    return {
        "title": title, "authors": authors, "description": desc[:300],
        "language": meta.get("lang") or meta.get("language"),
        "tags": [t.strip() for t in meta.get("tags", "").strip("[]").split(",") if t.strip()],
        "words": len(re.findall(r"\w+", body)), "cover": None,
    }


# ---------------------------------------------------------------- Ebook via Calibre
HAS_CALIBRE = shutil.which("ebook-meta") is not None


def calibre_meta(p: Path, cover_out: Path) -> dict:
    env = dict(os.environ, QT_QPA_PLATFORM="offscreen")
    env.pop("LIBRARY_PASSWORD", None)
    with tempfile.TemporaryDirectory() as td:
        tmp_cover = Path(td) / "cover.jpg"
        try:
            r = subprocess.run(["ebook-meta", str(p), f"--get-cover={tmp_cover}"],
                               capture_output=True, text=True, timeout=300, env=env)
            out = r.stdout
        except Exception as e:  # noqa: BLE001
            log(f"  ! ebook-meta lỗi với {private(p.name)}: {type(e).__name__}")
            return {}
        fields: dict[str, str] = {}
        last = None
        for line in out.splitlines():
            m = re.match(r"^([A-Za-z() ]+?)\s*:\s(.*)$", line)
            if m:
                last = m.group(1).strip()
                fields[last] = m.group(2).strip()
            elif last and line.startswith(" "):
                fields[last] += "\n" + line.strip()
        cover = None
        if tmp_cover.exists() and tmp_cover.stat().st_size > 500:
            cover_out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(tmp_cover, cover_out)
            cover = cover_out.name
    authors = []
    for a in (fields.get("Author(s)") or "").split(" & "):
        a = re.sub(r"\s*\[.*?\]\s*$", "", a).strip()
        if a and a.lower() != "unknown":
            authors.append(a)
    title = fields.get("Title")
    if title and title.lower() == "unknown":
        title = None
    desc = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", fields.get("Comments", ""))).strip()
    return {
        "title": title, "authors": authors, "description": desc[:300],
        "language": (fields.get("Languages") or "").split(",")[0].strip() or None,
        "tags": [t.strip() for t in fields.get("Tags", "").split(",") if t.strip()],
        "publisher": fields.get("Publisher"),
        "published": (fields.get("Published") or "")[:10] or None,
        "cover": cover,
    }


# ---------------------------------------------------------------- Git dates
def git_added_dates() -> dict[str, str]:
    try:
        out = subprocess.run(
            ["git", "-c", "core.quotepath=off", "log", "--diff-filter=A",
             "--name-only", "--pretty=format:@@%cI", "--", "books"],
            cwd=ROOT, capture_output=True, text=True, timeout=120,
        ).stdout
    except Exception:
        return {}
    dates: dict[str, str] = {}
    cur = None
    for line in out.splitlines():
        if line.startswith("@@"):
            cur = line[2:]
        elif line.strip() and cur:
            dates[line.strip()] = cur
    return dates


# ---------------------------------------------------------------- Main
def iter_sources():
    """(file, id_key, category) cho mọi file sách."""
    config = load_json(CONFIG_FILE, {})
    for root, prefix, top_cat in ((BOOKS_DIR, "books", ""), (DRIVE_DIR, "drive", config.get("drive_category", "Google Drive"))):
        if not root.exists():
            continue
        for p in sorted(x for x in root.rglob("*") if x.is_file()):
            rel_parts = p.relative_to(root).parts
            if any(part.startswith(".") for part in rel_parts) or not ext_of(p.name):
                continue
            category = rel_parts[0] if len(rel_parts) > 1 else top_cat
            yield p, f"{prefix}/{'/'.join(rel_parts)}", category


def main() -> int:
    config = load_json(CONFIG_FILE, {})
    if DRIVE_DIR.exists() and any(DRIVE_DIR.rglob("*")) and not ENCRYPT:
        log("✗ Có sách tải từ Google Drive nhưng chưa đặt LIBRARY_PASSWORD.")
        log("  Dừng lại để không đưa sách lên trang công khai. Hãy thêm secret LIBRARY_PASSWORD.")
        return 1

    vault = Vault(PASSWORD, make_salt()) if ENCRYPT else None
    log(f"Chế độ: {'MÃ HOÁ' if ENCRYPT else 'công khai'} · Calibre: {'có' if HAS_CALIBRE else 'không'}")

    cache = load_json(CACHE_FILE, {})
    if cache.get("_version") != CACHE_VERSION:
        cache = {"_version": CACHE_VERSION}
    CACHE_COVERS.mkdir(parents=True, exist_ok=True)
    added_git = git_added_dates()
    prev = previous_library(vault)

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    (OUT / ("data" if ENCRYPT else "covers")).mkdir()

    books, used = [], set()
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for i, (p, key, category) in enumerate(iter_sources(), 1):
        fmt = FORMATS[ext_of(p.name)]
        digest = sha1_file(p)
        used.add(digest)
        meta = cache.get(digest)
        if meta is None:
            log(f"• [{i}] đọc metadata: {private(key)}")
            if fmt in TEXT_FORMATS:
                meta = text_meta(p, fmt)
            elif HAS_CALIBRE:
                meta = calibre_meta(p, CACHE_COVERS / f"{digest[:16]}.jpg")
            else:
                meta = {}
            cache[digest] = meta
        meta = meta or {}

        book_id = hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]
        st = p.stat()
        book = {
            "id": book_id,
            "title": meta.get("title") or nice_title_from_filename(p),
            "authors": meta.get("authors") or [],
            "format": fmt,
            "size": st.st_size,
            "v": digest[:8],
            "category": category,
            "cover": None,
            "added": added_git.get(key) or prev.get(book_id, {}).get("added")
                     or (now if key.startswith("drive/") else datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat()),
        }
        cover_src = CACHE_COVERS / meta["cover"] if meta.get("cover") else None
        if ENCRYPT:
            name = vault.obscure(key + digest)
            (OUT / "data" / f"{name}.bin").write_bytes(vault.encrypt(p.read_bytes()))
            book.update(path=f"data/{name}.bin", name=p.name, enc=True)
            if cover_src and cover_src.exists():
                cname = vault.obscure("cover:" + digest)
                (OUT / "data" / f"{cname}.bin").write_bytes(vault.encrypt(cover_src.read_bytes()))
                book["cover"] = f"data/{cname}.bin"
        else:
            book["path"] = key  # books/...
            if cover_src and cover_src.exists():
                shutil.copyfile(cover_src, OUT / "covers" / meta["cover"])
                book["cover"] = f"covers/{meta['cover']}"
        for k in ("description", "language", "tags", "publisher", "published", "words"):
            if meta.get(k):
                book[k] = meta[k]
        books.append(book)

    for k in [k for k in cache if k != "_version" and k not in used]:
        c = cache.pop(k) or {}
        if c.get("cover"):
            (CACHE_COVERS / c["cover"]).unlink(missing_ok=True)
    CACHE_FILE.write_text(json.dumps(cache, ensure_ascii=False, indent=1), "utf-8")

    books.sort(key=lambda b: b["added"], reverse=True)
    library = {
        "title": config.get("title", "Thư viện của tôi"),
        "subtitle": config.get("subtitle", ""),
        "generated": now,
        "books": books,
    }

    for f in APP_FILES:
        if (ROOT / f).exists():
            shutil.copy2(ROOT / f, OUT / f)
    for d in APP_DIRS:
        shutil.copytree(ROOT / d, OUT / d)
    (OUT / ".nojekyll").write_text("")

    lib_bytes = json.dumps(library, ensure_ascii=False).encode("utf-8")
    if ENCRYPT:
        (OUT / "library.enc").write_bytes(vault.encrypt(lib_bytes))
        (OUT / "vault.json").write_text(json.dumps({
            "v": 1, "kdf": "PBKDF2-SHA256", "iterations": PBKDF2_ITER,
            "salt": base64.b64encode(vault.salt).decode(),
            "check": base64.b64encode(vault.encrypt(b"thu-vien-ok")).decode(),
        }), "utf-8")
        lib_files = ["vault.json", "library.enc"]
    else:
        if BOOKS_DIR.exists():
            shutil.copytree(BOOKS_DIR, OUT / "books", ignore=shutil.ignore_patterns(".*"))
        (OUT / "library.json").write_bytes(lib_bytes)
        lib_files = ["library.json"]

    version = (os.environ.get("GITHUB_SHA") or hashlib.sha1(lib_bytes).hexdigest())[:10] + secrets.token_hex(2)
    precache = ["./", "index.html", "reader.html", "manifest.webmanifest", *lib_files]
    precache += sorted(x.relative_to(OUT).as_posix() for x in (OUT / "assets").rglob("*") if x.is_file())
    precache += ["vendor/markdown-it.min.js", "vendor/purify.min.js", "vendor/hljs/highlight.min.js",
                 "vendor/hljs/github.min.css", "vendor/hljs/github-dark.min.css"]
    precache += sorted(x.relative_to(OUT).as_posix() for x in (OUT / "vendor/foliate-js").rglob("*.js")
                       if "pdfjs" not in x.parts)
    sw = (OUT / "sw.js").read_text("utf-8")
    sw = sw.replace("__VERSION__", version).replace("__PRECACHE__", json.dumps(precache, indent=1))
    (OUT / "sw.js").write_text(sw, "utf-8")

    total = sum(b["size"] for b in books)
    log(f"✓ {len(books)} cuốn ({total / 1048576:.1f} MB){' – đã mã hoá' if ENCRYPT else ''} → _site/")
    site_size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    big = [b for b in books if b["size"] > 95 * 1048576]
    if big:
        log(f"⚠ {len(big)} file lớn hơn 95 MB – nên tách nhỏ.")
    if site_size > 950 * 1048576:
        log(f"✗ Site nặng {site_size / 1048576:.0f} MB – vượt giới hạn 1 GB của GitHub Pages.")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
