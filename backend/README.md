# backend/

API **FastAPI** của Commitment Stake: trả dữ liệu sự kiện (gộp metadata off-chain với số liệu đọc từ contract), đăng nhập bằng ví, và ký bằng chứng check-in EIP-712. Phụ trách: **Phúc Thịnh**.

Backend **chỉ đọc** blockchain, không bao giờ gửi giao dịch hay giữ tiền. Mọi giao dịch (approve, register, checkIn, finalize, claim…) do người dùng tự ký bằng ví trên frontend.

## Cấu trúc

```
backend/
├── app/
│   ├── main.py            # điểm chạy: uvicorn app.main:app
│   ├── factory.py         # dựng app (test tự dựng app với cấu hình riêng)
│   ├── config.py          # đọc .env; địa chỉ contract lấy từ shared/deployments/fuji.json
│   ├── database.py        # bảng SQLite: metadata, challenge, phiên đăng nhập, nhật ký cấp QR
│   ├── schemas.py         # hình dạng JSON vào/ra (camelCase)
│   ├── views.py           # ghép dữ liệu on-chain + off-chain
│   ├── routes/            # system.py, auth.py, events.py, checkin.py
│   └── services/
│       ├── qr_signing.py  # ký EIP-712 "giấy xác nhận có mặt"
│       ├── chain.py       # RpcChain (Fuji thật) và MockChain (dữ liệu giả)
│       ├── pool_abi.py    # ABI dự phòng khi shared/abi/ chưa có
│       ├── auth.py        # đăng nhập bằng chữ ký ví
│       └── rate_limit.py
├── scripts/               # new_signer.py, check_chain.py, metadata.py
├── tests/                 # pytest, không cần mạng
├── requirements.txt / requirements-dev.txt
└── .env.example
```

## Cài và chạy

Cần Python **3.12**.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
cp .env.example .env
python -m scripts.new_signer     # tạo ví ký check-in, tự ghi khóa vào .env, chỉ in địa chỉ
uvicorn app.main:app --reload    # http://127.0.0.1:8000/docs
pytest
```

### Hai chế độ

| Chế độ | Khi nào | Dữ liệu |
|---|---|---|
| `mock` | Chưa có địa chỉ `CommitmentPool` trong `shared/deployments/fuji.json` | 3 sự kiện **giả** trong bộ nhớ: một sự kiện đang mở check-in, một sự kiện đang mở đăng ký, một sự kiện đã chốt. Khởi động lại để làm mới giờ. |
| `rpc` | Đã có địa chỉ `CommitmentPool` (**hiện tại**) | Đọc contract thật trên Fuji |

`CHAIN_MODE=auto` (mặc định) tự chọn. `GET /health` và `GET /config` cho biết đang ở chế độ nào. Ở chế độ mock, đặt `MOCK_ORGANIZERS=<địa chỉ ví>` để một ví thật được coi là organizer của các sự kiện mẫu.

### Sau mỗi lần deploy contract

1. Người deploy cập nhật `shared/deployments/fuji.json` và `shared/abi/CommitmentPool.json`.
2. Khởi động lại backend (tự chuyển sang `rpc`).
3. Chạy `python -m scripts.check_chain`: kiểm tra đúng mạng, có contract, ABI đọc được, **digest EIP-712 của Python bằng `hashCheckIn()` của contract**, và các sự kiện có `checkInSigner` trùng ví ký của backend.

## API

Tất cả JSON dùng camelCase. Thử trực tiếp tại `/docs`.

| Method | Endpoint | Ai gọi | Mục đích |
|---|---|---|---|
| GET | `/health` | công khai | `{"status":"ok","mode":"rpc"\|"mock"}` |
| GET | `/config` | công khai | chainId, địa chỉ contract, **`checkInSignerAddress`** (truyền vào `createEvent`), domain EIP-712 |
| GET | `/events?organizer=0x…` | công khai | Danh sách sự kiện, mới nhất trước; `organizer` để lọc cho Organizer Dashboard |
| GET | `/events/{id}` | công khai | Chi tiết một sự kiện |
| GET | `/events/{id}/stats` | công khai | Số liệu đọc từ biến đếm của contract |
| GET | `/events/{id}/attendees` | công khai | Ví đã đăng ký + trạng thái vé (dữ liệu on-chain vốn công khai) |
| GET | `/auth/challenge?address=0x…` | công khai | Bước 1 đăng nhập: chuỗi để ví ký |
| POST | `/auth/verify` | công khai | Bước 2: gửi chữ ký, nhận token (12 giờ) |
| GET | `/auth/me` | đã đăng nhập | `{address, isOrganizer, isAdmin}` đọc từ contract |
| POST | `/auth/logout` | đã đăng nhập | Hủy token |
| POST | `/events/metadata` | organizer **của sự kiện** | Lưu tên, mô tả, địa điểm, banner |
| POST | `/checkin/issue` | organizer **của sự kiện** | Cấp bằng chứng check-in (sau khi đã nhìn tận mắt người tham dự) |
| GET | `/checkin/status?eventId=&attendee=` | công khai | Trạng thái vé + bằng chứng còn hạn (nút "Lấy bằng chứng check-in") |

### Một sự kiện (`GET /events/{id}`)

```json
{
  "eventId": 1, "title": "AI Workshop", "description": "...", "location": "VNU", "bannerUrl": null,
  "hasMetadata": true,
  "organizer": "0x…", "fundWallet": "0x…", "checkInSigner": "0x…",
  "depositAmount": "3.00", "depositAmountRaw": "3000000", "capacity": 50,
  "registrationDeadline": "2026-11-20T07:30:00+07:00", "startTime": "…", "endTime": "…",
  "checkInStart": "…", "checkInEnd": "…",
  "registrationDeadlineUnix": 1795393800, "startTimeUnix": 0, "endTimeUnix": 0, "checkInStartUnix": 0, "checkInEndUnix": 0,
  "qrTtlSeconds": 600, "noShowRule": "ATTENDEE_SPLIT",
  "status": "OPEN", "displayStatus": "open",
  "registeredCount": 2, "checkedInCount": 1, "seatsLeft": 48
}
```

- `status` là trạng thái thật trên contract (`OPEN` / `FINALIZED` / `CANCELLED`).
- `displayStatus` là nhãn cho giao diện: `open` (còn nhận đăng ký), `closed` (hết hạn đăng ký hoặc hết chỗ, sự kiện chưa xong), `ended`, `cancelled`.
- Sự kiện có trên contract nhưng chưa có metadata: `hasMetadata=false`, `title="Sự kiện #<id>"`.

### Đăng nhập bằng ví

```
GET  /auth/challenge?address=0xABC  -> { address, nonce, message, expiresAt }
     ví ký đúng chuỗi `message` (signMessage, không tốn phí)
POST /auth/verify { address, nonce, signature } -> { token, address, expiresAt }
     các request sau gửi header: Authorization: Bearer <token>
```

Challenge dùng một lần, hết hạn sau 5 phút. Backend chỉ lưu SHA-256 của token.

### Cấp bằng chứng check-in

`POST /checkin/issue { "eventId": 1, "attendee": "0x…" }` → 

```json
{
  "eventId": 1, "attendee": "0x…", "nonce": "2934…(chuỗi)", "deadline": 1795000600,
  "deadlineIso": "…", "signature": "0x…(65 byte)", "signer": "0x…",
  "chainId": 43113, "verifyingContract": "0x…",
  "checkInUrl": "http://localhost:5173/checkin?eventId=1&attendee=0x…&nonce=…&deadline=…&signature=0x…",
  "reused": false
}
```

Backend kiểm tra trước khi ký: người gọi là organizer của sự kiện; sự kiện `OPEN`; `checkInSigner` của sự kiện trùng ví ký của backend; vé đang `REGISTERED`; đang trong khung giờ check-in theo **thời gian block**. `deadline = min(thời gian block mới nhất + qrTtlSeconds, checkInEnd)`. Nếu ví đó còn bằng chứng hạn trên 30 giây thì trả lại bằng chứng cũ (`reused: true`). Mỗi organizer tối đa 60 lần/phút. Mỗi lần cấp được ghi vào nhật ký (không ghi chữ ký).

Attendee gửi giao dịch `checkIn(eventId, nonce, deadline, signature)` từ **chính ví `attendee`**. `nonce` là chuỗi, phải đổi bằng `BigInt(nonce)`.

### Lỗi

Mọi lỗi nghiệp vụ có dạng `{"error": {"code": "...", "message": "..."}}`. Lỗi dữ liệu đầu vào (422) theo định dạng mặc định của FastAPI.

| HTTP | `code` | Ý nghĩa |
|---|---|---|
| 400 | `INVALID_ADDRESS` | Địa chỉ ví sai định dạng |
| 401 | `NOT_AUTHENTICATED` | Thiếu token, token sai hoặc hết hạn |
| 401 | `CHALLENGE_NOT_FOUND` / `CHALLENGE_USED` / `CHALLENGE_EXPIRED` | Xin challenge mới |
| 401 | `BAD_SIGNATURE` | Chữ ký không phải của ví đó |
| 403 | `NOT_EVENT_ORGANIZER` | Không phải organizer của sự kiện này |
| 404 | `EVENT_NOT_FOUND` | Không có sự kiện trên contract |
| 409 | `NOT_REGISTERED` / `ALREADY_CHECKED_IN` | Trạng thái vé không cho cấp QR |
| 409 | `CHECKIN_NOT_STARTED` / `CHECKIN_CLOSED` / `CHECKIN_CLOSING` | Ngoài giờ check-in (hoặc còn dưới 10 giây) |
| 409 | `EVENT_NOT_OPEN` | Sự kiện đã chốt hoặc đã hủy |
| 409 | `SIGNER_MISMATCH` | Sự kiện tạo với `checkInSigner` khác ví ký của backend |
| 429 | `RATE_LIMITED` | Cấp QR quá nhanh |
| 503 | `SIGNER_NOT_CONFIGURED` | Backend chưa có `QR_SIGNER_PRIVATE_KEY` |
| 503 | `CHAIN_UNAVAILABLE` | Không đọc được Fuji (RPC lỗi, ABI không khớp…) — backend không bịa số liệu |

## Script

| Lệnh (trong `backend/`) | Làm gì |
|---|---|
| `python -m scripts.new_signer` | Tạo ví ký check-in, ghi khóa vào `.env` (quyền 600), chỉ in địa chỉ. Không ghi đè nếu đã có. |
| `python -m scripts.check_chain` | Kiểm tra backend đã nối đúng contract trên Fuji |
| `python -m scripts.metadata export <file>` / `import <file>` | Sao lưu / nạp lại metadata sự kiện |

## Deploy (Render, gói miễn phí)

Bản đang chạy: **https://commitment-stake-api.onrender.com** (chế độ `rpc`, nhánh `main`).

- Web Service, Language `Python 3`, Root Directory: `backend` · Build: `pip install -r requirements.txt` · Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
- Biến môi trường: `QR_SIGNER_PRIVATE_KEY` (secret), `PYTHON_VERSION=3.12.10`, `CORS_ORIGINS` và `FRONTEND_URL` = địa chỉ frontend (thêm cả `http://localhost:5173` khi cần thử ở máy). Địa chỉ contract tự đọc từ `shared/deployments/fuji.json` trong repo.
- **Settings → Build Filters → Included Paths:** `backend/**` và `shared/**`. Thiếu `shared/**` thì đổi `fuji.json` sẽ không tự deploy lại (Render chỉ theo dõi Root Directory).
- **Health Check Path:** `/health` (backend không có trang `/`, nên kiểm tra mặc định sẽ ghi 404 vào log).
- Gói miễn phí xóa file SQLite khi deploy lại: xuất metadata bằng `scripts.metadata export`, commit file đó, rồi đặt `METADATA_SEED_FILE=<đường dẫn>` để backend tự nạp sự kiện còn thiếu khi khởi động.
- Gói miễn phí "ngủ" khi không có ai dùng: mở `/health` vài phút trước khi demo.

## Bảo mật

- Khóa ký check-in chỉ nằm trong `backend/.env` (hoặc biến môi trường bí mật trên máy chủ); không commit, không in ra log. `Settings` và `CheckInSigner` không bao giờ in khóa.
- Ví ký check-in không cần AVAX, không dùng cho việc gì khác. Lộ khóa thì tạo ví mới và tạo lại sự kiện với `checkInSigner` mới.
- `/checkin/issue` yêu cầu đăng nhập và đúng organizer của sự kiện, có giới hạn tần suất và nhật ký.
- Backend không giữ khóa của người dùng và không tự đánh dấu "đã hoàn cọc": mọi trạng thái vé đọc từ contract.
- CORS chỉ mở cho địa chỉ trong `CORS_ORIGINS` (không cho dùng `*`); dùng token trong header, không dùng cookie.
