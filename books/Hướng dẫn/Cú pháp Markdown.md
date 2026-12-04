# Cú pháp Markdown

Tài liệu mẫu để xem thư viện hiển thị Markdown như thế nào.

## Chữ

Chữ **đậm**, chữ *nghiêng*, ~~gạch ngang~~, `code ngắn` và [liên kết](https://github.com).

> Trích dẫn: một cuốn sách hay là một người bạn tốt.

## Danh sách

- Mục một
- Mục hai
  - Mục con
- [x] Việc đã xong
- [ ] Việc chưa xong

1. Bước một
2. Bước hai

## Code

```python
def doc_sach(ten: str, trang: int = 1) -> str:
    """Trả về lời nhắc đọc sách."""
    return f"Hôm nay đọc '{ten}' từ trang {trang}"

print(doc_sach("Sổ tay đọc sách"))
```

```javascript
const books = await fetch('library.json').then(r => r.json())
console.log(`Có ${books.books.length} cuốn sách`)
```

## Bảng

| Ngày | Sách | Số trang |
|---|---|---:|
| Thứ Hai | Sổ tay đọc sách | 24 |
| Thứ Ba | Tài liệu dự án | 12 |

## Ảnh

Ảnh đặt cạnh file `.md` và dùng đường dẫn tương đối sẽ hiển thị bình thường:

![Biểu tượng thư viện](anh/bieu-tuong.svg)

---

Quay lại [Bắt đầu sử dụng](Bắt%20đầu%20sử%20dụng.md).
