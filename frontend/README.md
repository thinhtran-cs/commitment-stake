# frontend/

Website **React + Vite + Tailwind CSS**, responsive cho mobile. Phụ trách: **Trâm Anh**.

## Màn hình chính

1. **Explore Events** — danh sách sự kiện, tìm kiếm, lọc Open / Closed / Ended
2. **Event Details** — thông tin sự kiện, mức cọc, quy tắc no-show, nút Register
3. **My Ticket** — trạng thái cọc / check-in / hoàn tiền, transaction hash
4. **Organizer Dashboard** — tạo sự kiện, danh sách attendee, cấp QR check-in, Finalize

## Khởi tạo (chưa làm)

```bash
npm create vite@latest frontend -- --template react
```

Chạy lệnh ở gốc repo; vì thư mục `frontend/` đã có file README này, Vite sẽ hỏi cách xử lý thư mục không trống — chọn **Ignore files and continue** (đừng chọn Remove).

## Yêu cầu hiển thị

- Mọi giao dịch phải có trạng thái: đang xử lý / thành công / thất bại, kèm link tx hash trên explorer.
- Dữ liệu mẫu (mock) phải được dán nhãn rõ; không giả lập dữ liệu on-chain.
- ABI và địa chỉ contract lấy từ [`../shared/`](../shared/README.md).
- Gọi backend qua [`src/services/backendApi.js`](src/services/backendApi.js); bảng đổi tên trường từ dữ liệu mẫu sang API ở [`LOG.md`](../LOG.md) mục 3.2.
