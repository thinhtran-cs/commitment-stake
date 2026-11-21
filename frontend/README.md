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
- Gọi backend qua [`src/services/backendApi.js`](src/services/backendApi.js) (không cần thư viện mới). Đặt `VITE_API_URL` trong `frontend/.env`: `https://commitment-stake-api.onrender.com` (bản đang chạy) hoặc `http://127.0.0.1:8000` khi chạy backend trên máy.

## Ghép với backend

Đổi tên trường của dữ liệu mẫu sang tên của API (chi tiết API ở [`backend/README.md`](../backend/README.md)):

| `mockData.js` hiện tại | API |
|---|---|
| `id: 'evt-…'` | `eventId` (số) |
| `date`, `startTime: '14:00'`, `endTime` | `startTime`, `endTime` (ISO, có múi giờ) hoặc `startTimeUnix`… |
| `venue` | `location` |
| `banner` | `bannerUrl` (có thể `null` → dùng ảnh mặc định) |
| `depositUsdc: 10` | `depositAmount: "3.00"` (hiển thị) + `depositAmountRaw` (gửi contract) |
| `status: 'open' \| 'closed' \| 'ended'` | `displayStatus` (thêm giá trị `cancelled`) |
| `organizer: { name }` | `organizer` là địa chỉ ví |

Việc cần làm khi ghép:
- `EVENT_STATUS_META` thêm `cancelled`.
- Thêm route `/checkin` để mở link trong QR.
- Đổi `code` lỗi thành câu tiếng Việt (bảng lỗi trong `backend/README.md`).
- Địa chỉ `DEMO_WALLET` trong `mockData.js` sai checksum (`0x7a3F9c2E…`); `getAddress` của viem sẽ báo lỗi nếu dùng. Dạng đúng: `0x7a3f9c2e8B1D4F6A0e5C7b9D2F8A1c3e6B4f0D91`.
- Kiểm tra quyền Organizer bằng `isOrganizer(address)` đọc thẳng từ contract (hoặc `GET /auth/me`); chỉ dùng để ẩn/hiện giao diện.
- Form tạo sự kiện nên chặn trước các điều kiện contract kiểm tra (bảng `InvalidConfig` trong [`contracts/README.md`](../contracts/README.md)): hạn đăng ký ở tương lai và không sau giờ bắt đầu, `checkInEnd` sau hạn đăng ký, cọc 2–5 mUSDC, TTL 1–30 phút. `checkInSigner` lấy từ `GET /config`.
- Đổi tên lỗi contract (`EventFull`, `SignatureExpired`…) thành câu tiếng Việt; danh sách lỗi ở [`shared/interfaces/ICommitmentPool.sol`](../shared/interfaces/ICommitmentPool.sol).

## Contract trên Fuji

Địa chỉ đọc từ [`shared/deployments/fuji.json`](../shared/deployments/fuji.json), ABI từ [`shared/abi/`](../shared/abi/): `CommitmentPool` `0x6729ED19F1871805b9b787BAe1218E51D372501a`, `MockUSDC` `0xcAE31f188DFA760f32Fb2CF03cc99Ebac9b2e867` (6 chữ số thập phân: 3 mUSDC = `3000000`).
