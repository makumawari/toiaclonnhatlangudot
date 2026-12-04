---
title: Bắt đầu sử dụng thư viện
author: Thư viện
---

# Bắt đầu sử dụng thư viện

Đây là thư viện sách cá nhân chạy hoàn toàn trên trình duyệt. Bạn mở được nó trên điện thoại, máy tính bảng hay máy tính mà **không cần cài ứng dụng nào**.

## Thêm sách vào thư viện

**Cách 1: qua Google Drive (khuyên dùng).** Bỏ file vào thư mục Drive đã kết nối với thư viện. Mỗi thư mục con sẽ thành một **kệ**. Thư viện tự đồng bộ mỗi 6 tiếng; muốn cập nhật ngay thì vào GitHub, tab **Actions**, chọn *Build & Deploy thư viện* rồi bấm **Run workflow**.

**Cách 2: qua repo GitHub.** Bỏ file vào thư mục `books/` rồi commit và push. Lưu ý: file trong repo công khai thì ai cũng tải được bản gốc, dù trang có khoá bằng mật khẩu.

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

Thư viện được **mã hoá bằng mật khẩu** (AES-256). Trang web chỉ chứa dữ liệu đã mã hoá: không ai đọc được tên sách hay nội dung nếu không có mật khẩu. Sách chỉ được giải mã ngay trong trình duyệt của bạn.

- Nút 🔒 ở góc trên trang chủ dùng để khoá lại và quên mật khẩu trên thiết bị đang dùng.
- Đổi mật khẩu bằng cách sửa secret `LIBRARY_PASSWORD` trên GitHub rồi chạy lại workflow. Mọi thiết bị sẽ phải nhập mật khẩu mới.

## Giới hạn của GitHub

- Mỗi file tối đa **100 MB**.
- Toàn bộ trang nên dưới **1 GB**.
- Băng thông khoảng **100 GB mỗi tháng**.

Xem thêm tài liệu mẫu: [Cú pháp Markdown](Cú%20pháp%20Markdown.md).
