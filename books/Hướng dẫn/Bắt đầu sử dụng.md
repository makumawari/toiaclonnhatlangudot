---
title: Bắt đầu sử dụng thư viện
author: Thư viện
---

# Bắt đầu sử dụng thư viện

Đây là thư viện sách cá nhân chạy hoàn toàn trên trình duyệt. Bạn mở được nó trên điện thoại, máy tính bảng hay máy tính mà **không cần cài ứng dụng nào**.

## Thêm sách vào thư viện

1. Bỏ file sách vào thư mục `books/` trong repo. Mỗi thư mục con sẽ thành một **kệ** (ví dụ `books/Kinh tế/`, `books/Lập trình/`).
2. Commit và push lên nhánh `main`.
3. Đợi khoảng 1–3 phút để GitHub Actions dựng lại trang. Sách mới sẽ xuất hiện kèm ảnh bìa, tên sách và tác giả.

```bash
git add books/
git commit -m "Thêm sách mới"
git push
```

Bạn cũng có thể kéo thả file trực tiếp trên trang web GitHub: mở thư mục `books/`, bấm **Add file → Upload files**.

## Định dạng được hỗ trợ

| Định dạng | Ghi chú |
|---|---|
| EPUB | Định dạng phổ biến nhất, hiển thị tốt nhất |
| MOBI, AZW, AZW3 (KF8) | File Kindle **không có DRM** |
| PDF | Hiển thị theo trang, có bật chế độ tối |
| FB2, CBZ | Sách FictionBook, truyện tranh |
| Markdown (`.md`), TXT | Tài liệu, ghi chú; có mục lục tự động và tô màu code |

> **Lưu ý về Kindle:** sách mua trên Amazon thường được khoá bằng DRM. Không trình đọc web nào mở được những file này. Chỉ file MOBI/AZW3 không có DRM mới đọc được.

## Đọc sách

- **Lật trang:** chạm vào mép trái/phải màn hình, vuốt ngang, hoặc dùng phím `←` `→`.
- **Hiện/ẩn thanh công cụ:** chạm vào giữa màn hình.
- **Mục lục:** nút ☰ hoặc phím `T`. Tab bên cạnh để **tìm trong sách** (phím `/`).
- **Cỡ chữ, phông, giao diện Sáng / Giấy / Tối:** nút **Aa** hoặc phím `A`.
- **Toàn màn hình:** phím `F`.

Thư viện tự nhớ vị trí bạn đang đọc của từng cuốn. Trên trang chủ có mục **Đọc tiếp**.

## Đọc offline và cài như ứng dụng

- Trên điện thoại, mở trang bằng Safari hoặc Chrome rồi chọn **Thêm vào màn hình chính**. Thư viện sẽ có biểu tượng riêng và mở toàn màn hình như một ứng dụng.
- Cuốn nào bạn đã mở một lần sẽ được lưu lại, lần sau đọc được kể cả khi **không có mạng**.

## Mở sách từ máy mà không tải lên mạng

Bấm **Mở file** ở góc trên (hoặc kéo thả file vào trang). Sách chỉ được lưu trong trình duyệt của thiết bị đó, không gửi lên GitHub hay bất kỳ đâu. Cách này hợp với sách bạn không muốn công khai.

## Quyền riêng tư

Trang GitHub Pages là **công khai**: ai có đường link đều xem và tải được những gì trong thư mục `books/`. Chỉ đưa lên đó tài liệu của bạn hoặc sách bạn được phép chia sẻ.

## Giới hạn của GitHub

- Mỗi file tối đa **100 MB**.
- Toàn bộ trang nên dưới **1 GB**.
- Băng thông khoảng **100 GB mỗi tháng**.

Xem thêm tài liệu mẫu: [Cú pháp Markdown](Cú%20pháp%20Markdown.md).
