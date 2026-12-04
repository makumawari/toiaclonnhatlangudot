# 📚 Thư viện của tôi

Thư viện sách cá nhân chạy trên **GitHub Pages**. Bạn đọc được EPUB, MOBI, AZW, AZW3, PDF, Markdown… ngay trên trình duyệt của điện thoại hay máy tính mà không cần cài ứng dụng.

**Trang web:** https://makumawari.github.io/toiaclonnhatlangudot/

## Tính năng

- **Kệ sách**: ảnh bìa, tên sách và tác giả được lấy tự động từ file. Có tìm kiếm (gõ không dấu cũng được), lọc theo định dạng hoặc thư mục, sắp xếp, và xem dạng lưới hoặc danh sách.
- **Trình đọc ebook** dùng [foliate-js](https://github.com/johnfactotum/foliate-js):
  - Lật trang hoặc cuộn dọc, có mục lục và tìm trong sách.
  - Chỉnh được cỡ chữ, giãn dòng, phông chữ.
  - Ba giao diện **Sáng / Giấy / Tối**.
- **Markdown / TXT**: mục lục tự sinh từ tiêu đề, tô màu code, bảng, ảnh và link tương đối giữa các file.
- **Nhớ vị trí đọc** của từng cuốn, và trang chủ có mục **Đọc tiếp**.
- **PWA**: có thể "Thêm vào màn hình chính" như một ứng dụng. Sách đã mở một lần sẽ **đọc được offline**.
- **Mở file từ máy**: sách chỉ lưu trong trình duyệt, không tải lên mạng. Hợp với sách riêng tư.

| Định dạng | Hỗ trợ |
|---|---|
| EPUB | ✅ |
| MOBI, PRC, AZW, AZW3 / KF8 | ✅ chỉ file **không DRM** |
| PDF | ✅ |
| FB2, FBZ, CBZ | ✅ |
| Markdown, TXT | ✅ |

## Thư viện riêng tư: mã hoá + Google Drive

Khi đặt secret `LIBRARY_PASSWORD`, toàn bộ sách, ảnh bìa và danh sách sách sẽ được **mã hoá AES-256-GCM** lúc build. Khoá được sinh từ mật khẩu bằng PBKDF2-SHA256 với 600.000 vòng lặp. Trang web chỉ chứa dữ liệu đã mã hoá và chỉ giải mã trong trình duyệt khi nhập đúng mật khẩu. Log của workflow cũng không in tên sách.

| Secret (Settings → Secrets and variables → Actions) | Ý nghĩa |
|---|---|
| `LIBRARY_PASSWORD` | Mật khẩu thư viện. Nên dài, ví dụ một câu 4–5 từ |
| `DRIVE_FOLDER_ID` | ID thư mục Google Drive chứa sách (đoạn cuối của link thư mục) |
| `GDRIVE_SA_JSON` | Nội dung file khoá JSON của service account. Chia sẻ thư mục Drive cho email service account với quyền **Người xem**. Không đặt secret này thì thư mục phải để chế độ "Bất kỳ ai có đường liên kết" |

- Sách trên Drive được tải về lúc build và **không bao giờ được commit vào repo**.
- Nếu đặt `DRIVE_FOLDER_ID` mà thiếu `LIBRARY_PASSWORD`, build sẽ dừng lại để sách không bị đưa lên trang ở dạng công khai.
- Workflow tự chạy mỗi 6 tiếng. Muốn cập nhật ngay thì vào **Actions → Build & Deploy thư viện → Run workflow**.

## Thêm sách

- **Qua Google Drive:** bỏ file vào thư mục Drive; mỗi thư mục con là một kệ.
- **Qua repo:** bỏ file vào `books/` rồi push. Lưu ý repo là công khai, nên ai cũng xem được bản gốc của file trong `books/`.

Muốn đổi tên thư viện thì sửa `library.config.json`.

## Lần đầu bật GitHub Pages

Vào **Settings → Pages → Source** rồi chọn **GitHub Actions**.

## Chạy thử trên máy

```bash
# (tuỳ chọn) cài Calibre để lấy được ảnh bìa và metadata: sudo apt install calibre
pip install cryptography
LIBRARY_PASSWORD='mat khau thu' python3 scripts/build_library.py   # bỏ biến này = không mã hoá
python3 -m http.server -d _site 8000
# mở http://localhost:8000
```

## Cấu trúc

```
books/                    ← sách & tài liệu của bạn
library.config.json       ← tên thư viện
index.html, reader.html   ← kệ sách, trình đọc
assets/                   ← CSS, JS, icon
vendor/                   ← foliate-js, markdown-it, DOMPurify, highlight.js
sw.js, manifest.webmanifest ← PWA / offline
scripts/build_library.py  ← đọc metadata (Calibre), sinh library.json + ảnh bìa
.github/workflows/deploy.yml
```

## Lưu ý

- **Repo công khai**: file trong `books/` ai cũng xem được trên GitHub. Sách riêng tư nên để trên Google Drive.
- **Quên mật khẩu**: không có cách khôi phục. Chỉ cần đặt mật khẩu mới trong Secrets rồi chạy lại workflow, vì sách gốc vẫn còn trên Drive.
- **Giới hạn của GitHub**: mỗi file tối đa 100 MB, toàn site dưới 1 GB, băng thông khoảng 100 GB/tháng.
- **DRM**: sách Kindle mua trên Amazon thường có DRM nên không đọc được trên web.

## Giấy phép thư viện bên thứ ba

foliate-js (MIT), pdf.js (Apache-2.0), zip.js (BSD-3), fflate (MIT), markdown-it (MIT), DOMPurify (Apache-2.0/MPL-2.0), highlight.js (BSD-3).
