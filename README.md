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

## Thêm sách

1. Bỏ file vào `books/`. Mỗi thư mục con sẽ thành một kệ, ví dụ `books/Lập trình/`.
2. `git add books && git commit -m "Thêm sách" && git push`. Bạn cũng có thể upload trên web GitHub: **Add file → Upload files**.
3. GitHub Actions tự dựng lại trang trong khoảng 1–3 phút.

Muốn đổi tên thư viện thì sửa `library.config.json`.

## Lần đầu bật GitHub Pages

Vào **Settings → Pages → Build and deployment → Source** rồi chọn **GitHub Actions**. Sau đó vào tab **Actions** và chạy lại workflow *Build & Deploy thư viện*, hoặc push một commit bất kỳ.

## Chạy thử trên máy

```bash
# (tuỳ chọn) cài Calibre để lấy được ảnh bìa và metadata: sudo apt install calibre
python3 scripts/build_library.py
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

- **Công khai**: ai có link đều xem và tải được sách trong `books/`. Chỉ đưa lên đó tài liệu bạn được phép chia sẻ. Muốn giữ riêng tư thì dùng nút **Mở file**, hoặc chuyển sang Cloudflare Pages kết hợp Cloudflare Access.
- **Giới hạn của GitHub**: mỗi file tối đa 100 MB, toàn site dưới 1 GB, băng thông khoảng 100 GB/tháng.
- **DRM**: sách Kindle mua trên Amazon thường có DRM nên không đọc được trên web.

## Giấy phép thư viện bên thứ ba

foliate-js (MIT), pdf.js (Apache-2.0), zip.js (BSD-3), fflate (MIT), markdown-it (MIT), DOMPurify (Apache-2.0/MPL-2.0), highlight.js (BSD-3).
