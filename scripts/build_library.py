#!/usr/bin/env python3
"""
Quét thư mục books/, đọc metadata (tên sách, tác giả, ảnh bìa) và dựng site tĩnh vào _site/.

- Dùng Calibre (`ebook-meta`) nếu có để đọc EPUB / MOBI / AZW / AZW3 / FB2 / PDF.
  Không có Calibre thì vẫn chạy, chỉ lấy tên file làm tên sách.
- Markdown: đọc front matter (title/author) hoặc dòng tiêu đề "# ..." đầu tiên.
- Kết quả metadata được cache theo nội dung file (.cache/) để lần build sau nhanh hơn.

Chạy thử trên máy:
    python3 scripts/build_library.py
    python3 -m http.server -d _site 8000
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOOKS_DIR = ROOT / "books"
OUT = ROOT / "_site"
CACHE_DIR = ROOT / ".cache"
CACHE_FILE = CACHE_DIR / "meta-cache.json"
CACHE_COVERS = CACHE_DIR / "covers"
CONFIG_FILE = ROOT / "library.config.json"

# Các file / thư mục của ứng dụng được copy sang _site
APP_FILES = ["index.html", "reader.html", "manifest.webmanifest", "sw.js", "404.html"]
APP_DIRS = ["assets", "vendor"]

FORMATS = {
    ".epub": "epub",
    ".mobi": "mobi",
    ".prc": "mobi",
    ".azw": "azw",
    ".azw3": "azw3",
    ".kf8": "azw3",
    ".fb2": "fb2",
    ".fbz": "fb2",
    ".cbz": "cbz",
    ".pdf": "pdf",
    ".md": "md",
    ".markdown": "md",
    ".txt": "txt",
}
TEXT_FORMATS = {"md", "txt"}
CACHE_VERSION = 2


def log(*a):
    print(*a, file=sys.stderr)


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


def nice_title_from_filename(p: Path) -> str:
    name = p.name
    for ext in sorted(FORMATS, key=len, reverse=True):
        if name.lower().endswith(ext):
            name = name[: -len(ext)]
            break
    name = re.sub(r"[_]+", " ", name)
    name = re.sub(r"(?<=\w)-(?=\w)", " ", name) if " " not in name else name
    name = re.sub(r"\s+", " ", name).strip()
    return name[:1].upper() + name[1:] if name else p.name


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
    words = len(re.findall(r"\w+", body))
    return {
        "title": title,
        "authors": authors,
        "description": desc[:300],
        "language": meta.get("lang") or meta.get("language"),
        "tags": [t.strip() for t in meta.get("tags", "").strip("[]").split(",") if t.strip()],
        "words": words,
        "cover": None,
    }


# ---------------------------------------------------------------- Ebook via Calibre
HAS_CALIBRE = shutil.which("ebook-meta") is not None


def calibre_meta(p: Path, cover_out: Path) -> dict:
    env = dict(os.environ, QT_QPA_PLATFORM="offscreen", CALIBRE_NO_NATIVE_FILEDIALOGS="1")
    with tempfile.TemporaryDirectory() as td:
        tmp_cover = Path(td) / "cover.jpg"
        try:
            r = subprocess.run(
                ["ebook-meta", str(p), f"--get-cover={tmp_cover}"],
                capture_output=True, text=True, timeout=180, env=env,
            )
            out = r.stdout
        except Exception as e:  # noqa: BLE001
            log(f"  ! ebook-meta lỗi với {p.name}: {e}")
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
    if fields.get("Author(s)"):
        for a in fields["Author(s)"].split(" & "):
            a = re.sub(r"\s*\[.*?\]\s*$", "", a).strip()
            if a and a.lower() != "unknown":
                authors.append(a)
    title = fields.get("Title")
    if title and title.lower() in {"unknown", ""}:
        title = None
    desc = re.sub(r"<[^>]+>", " ", fields.get("Comments", ""))
    desc = re.sub(r"\s+", " ", desc).strip()
    return {
        "title": title,
        "authors": authors,
        "description": desc[:300],
        "language": (fields.get("Languages") or "").split(",")[0].strip() or None,
        "tags": [t.strip() for t in fields.get("Tags", "").split(",") if t.strip()],
        "publisher": fields.get("Publisher"),
        "published": (fields.get("Published") or "")[:10] or None,
        "cover": cover,
    }


# ---------------------------------------------------------------- Git dates
def git_added_dates() -> dict[str, str]:
    """Ngày file được thêm vào repo (commit đầu tiên chứa file)."""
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
            dates[line.strip()] = cur  # log đi từ mới -> cũ, giữ lần thêm cũ nhất
    return dates


# ---------------------------------------------------------------- Main
def main() -> int:
    config = load_json(CONFIG_FILE, {})
    cache = load_json(CACHE_FILE, {})
    if cache.get("_version") != CACHE_VERSION:
        cache = {"_version": CACHE_VERSION}
    CACHE_COVERS.mkdir(parents=True, exist_ok=True)
    added = git_added_dates()

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    (OUT / "covers").mkdir()

    if not HAS_CALIBRE:
        log("⚠ Không tìm thấy Calibre (ebook-meta) – sách điện tử sẽ dùng tên file làm tên sách.")

    books = []
    used_hashes = set()
    files = sorted(p for p in BOOKS_DIR.rglob("*") if p.is_file()) if BOOKS_DIR.exists() else []
    for p in files:
        rel = p.relative_to(ROOT).as_posix()
        if any(part.startswith(".") for part in p.relative_to(BOOKS_DIR).parts):
            continue
        ext = next((e for e in sorted(FORMATS, key=len, reverse=True) if p.name.lower().endswith(e)), None)
        if not ext:
            # ảnh, file đính kèm của markdown... vẫn được copy nhưng không thành "sách"
            continue
        fmt = FORMATS[ext]
        digest = sha1_file(p)
        used_hashes.add(digest)
        meta = cache.get(digest)
        if meta is None:
            log(f"• Đọc metadata: {rel}")
            if fmt in TEXT_FORMATS:
                meta = text_meta(p, fmt)
            elif HAS_CALIBRE:
                meta = calibre_meta(p, CACHE_COVERS / f"{digest[:16]}.jpg")
            else:
                meta = {}
            if meta or HAS_CALIBRE or fmt in TEXT_FORMATS:
                cache[digest] = meta
        meta = meta or {}

        cover_url = None
        if meta.get("cover"):
            src = CACHE_COVERS / meta["cover"]
            if src.exists():
                shutil.copyfile(src, OUT / "covers" / meta["cover"])
                cover_url = f"covers/{meta['cover']}"

        parts = p.relative_to(BOOKS_DIR).parts
        category = parts[0] if len(parts) > 1 else ""
        st = p.stat()
        book = {
            "id": hashlib.sha1(rel.encode("utf-8")).hexdigest()[:12],
            "title": meta.get("title") or nice_title_from_filename(p),
            "authors": meta.get("authors") or [],
            "format": fmt,
            "path": rel,
            "size": st.st_size,
            "v": digest[:8],
            "category": category,
            "cover": cover_url,
            "added": added.get(rel) or datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat(),
        }
        for k in ("description", "language", "tags", "publisher", "published", "words"):
            if meta.get(k):
                book[k] = meta[k]
        books.append(book)

    # Dọn cache không còn dùng
    for k in [k for k in cache if k != "_version" and k not in used_hashes]:
        c = cache.pop(k) or {}
        if c.get("cover"):
            (CACHE_COVERS / c["cover"]).unlink(missing_ok=True)
    CACHE_DIR.mkdir(exist_ok=True)
    CACHE_FILE.write_text(json.dumps(cache, ensure_ascii=False, indent=1), "utf-8")

    books.sort(key=lambda b: b["added"], reverse=True)
    library = {
        "title": config.get("title", "Thư viện của tôi"),
        "subtitle": config.get("subtitle", ""),
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "books": books,
    }

    # Copy ứng dụng
    for f in APP_FILES:
        if (ROOT / f).exists():
            shutil.copy2(ROOT / f, OUT / f)
    for d in APP_DIRS:
        shutil.copytree(ROOT / d, OUT / d)
    if BOOKS_DIR.exists():
        shutil.copytree(BOOKS_DIR, OUT / "books", ignore=shutil.ignore_patterns(".*"))
    (OUT / "library.json").write_text(json.dumps(library, ensure_ascii=False, indent=1), "utf-8")
    (OUT / ".nojekyll").write_text("")

    # Service worker: gắn version + danh sách file cần cache sẵn
    version = (os.environ.get("GITHUB_SHA") or hashlib.sha1(
        json.dumps(library, sort_keys=True).encode()).hexdigest())[:10]
    precache = ["./", "index.html", "reader.html", "manifest.webmanifest", "library.json"]
    for d in ("assets",):
        precache += sorted(x.relative_to(OUT).as_posix() for x in (OUT / d).rglob("*") if x.is_file())
    precache += [
        "vendor/markdown-it.min.js", "vendor/purify.min.js", "vendor/hljs/highlight.min.js",
        "vendor/hljs/github.min.css", "vendor/hljs/github-dark.min.css",
    ]
    precache += sorted(
        x.relative_to(OUT).as_posix() for x in (OUT / "vendor/foliate-js").rglob("*.js")
        if "pdfjs" not in x.parts
    )
    sw = (OUT / "sw.js").read_text("utf-8")
    sw = sw.replace("__VERSION__", version).replace("__PRECACHE__", json.dumps(precache, indent=1))
    (OUT / "sw.js").write_text(sw, "utf-8")

    total = sum(b["size"] for b in books)
    log(f"✓ {len(books)} cuốn sách / tài liệu ({total / 1048576:.1f} MB) → {OUT.relative_to(ROOT)}/")
    site_size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    if site_size > 900 * 1048576:
        log(f"⚠ Site nặng {site_size / 1048576:.0f} MB – GitHub Pages giới hạn 1 GB.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
