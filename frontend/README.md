# frontend/

Website **React + Vite + Tailwind CSS**, responsive cho mobile. Giao diện: **Trâm Anh**; ghép contract và backend: **Phúc Thịnh**.

## Chạy

Cần Node.js 20 trở lên.

```bash
cd frontend
cp .env.example .env      # VITE_API_URL=https://commitment-stake-api.onrender.com hoặc http://127.0.0.1:8000
npm ci
npm run dev               # http://localhost:5173
```

Mở bằng trình duyệt có **Core Wallet** (bật Testnet Mode). Ví Core loại Seedless có thể không ký được trên một số trình duyệt/mạng (`Failed to fetch`); khi đó dùng ví Core có cụm từ khôi phục.

## Màn hình và việc gì chạy on-chain

| Màn hình | Làm gì |
|---|---|
| Explore Events | Danh sách sự kiện từ `GET /events` (metadata + số liệu đọc từ contract) |
| Event Details | `approve` (nếu cần) rồi `register`: đặt cọc mUSDC vào `CommitmentPool` |
| My Ticket | Trạng thái vé đọc từ contract; nút **Get my check-in proof** (dự phòng khi không quét được QR); nút **Claim** phần chia no-show sau khi chốt |
| `/checkin?…` | Trang mở từ QR: gửi `checkIn` bằng chữ ký EIP-712 do backend cấp, nhận lại cọc ngay |
| Organizer Dashboard | Chỉ hiện cho ví `isOrganizer` (đọc thẳng contract). Tạo sự kiện (`createEvent`, rồi lưu tên/mô tả vào backend), cấp QR cho từng attendee (`POST /checkin/issue`, cần ký đăng nhập), `finalize` sau giờ đóng check-in |

Mọi giao dịch có trạng thái chờ / thành công / thất bại, kèm link tx hash trên explorer Fuji. Lỗi của contract được đổi sang câu dễ hiểu (`src/services/contracts.js`, bảng `CONTRACT_ERRORS`).

## Mã nguồn

| File | Vai trò |
|---|---|
| `src/services/contracts.js` | Đọc và ghi contract bằng `viem`: mô phỏng trước khi gửi, chờ xác nhận, giải mã lỗi |
| `src/services/blockchainService.js` | Kết nối ví Core, chuyển sang mạng Fuji, ký tin nhắn đăng nhập |
| `src/services/backendApi.js` | Gọi backend FastAPI (đăng nhập bằng ví, metadata, cấp QR) |
| `src/services/eventApi.js` | Đổi dữ liệu backend sang dạng các component dùng |
| `src/context/DemoContext.jsx` | Trạng thái chung và các thao tác (đăng ký, check-in, tạo sự kiện, finalize, claim) |

ABI và địa chỉ contract import thẳng từ [`../shared/`](../shared/README.md) (Vite được phép đọc thư mục cha, xem `vite.config.js`).

## Deploy (Render Static Site)

- Root Directory `frontend` · Build `npm ci && npm run build` · Publish directory `dist`.
- Environment: `VITE_API_URL=https://commitment-stake-api.onrender.com`.
- Redirects/Rewrites: `/*` → `/index.html` (Rewrite), để mở thẳng link `/checkin?…` từ QR.
- Sau khi có URL frontend: trên service backend đặt `FRONTEND_URL=<url frontend>` và thêm URL đó vào `CORS_ORIGINS`.
