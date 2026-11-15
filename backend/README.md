# backend/

API **FastAPI** phục vụ metadata sự kiện và ký bằng chứng check-in EIP-712. Phụ trách: **Phúc Thịnh**.

## Cấu trúc dự kiến

```
backend/
├── app/
│   ├── main.py
│   ├── database.py
│   ├── routes/        # events.py, checkin.py
│   └── services/      # qr_signing.py
├── tests/
├── requirements.txt       # thư viện chạy backend (đã ghim phiên bản)
├── requirements-dev.txt   # thêm pytest, httpx để test
└── .env.example
```

## API dự kiến

| Method | Endpoint | Mục đích |
|---|---|---|
| GET | `/health` | Kiểm tra backend đang chạy |
| GET | `/events` | Danh sách sự kiện |
| GET | `/events/{id}` | Chi tiết sự kiện |
| GET | `/events/{id}/stats` | Thống kê đăng ký / check-in / no-show |
| POST | `/events/metadata` | Lưu mô tả, banner, địa điểm (chỉ organizer) |
| POST | `/checkin/issue` | Cấp chữ ký check-in (chỉ organizer/staff, sau khi xác minh có mặt) |
| GET | `/checkin/status` | Trạng thái check-in theo `eventId` + `attendee` |

## Cài môi trường

Cần Python **3.11+**. Mỗi thành viên tự tạo `.venv` trên máy mình (thư mục này đã bị gitignore):

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
cp .env.example .env
```

Khi thêm thư viện mới: cài bằng `pip install <tên>`, rồi **tự thêm một dòng ghim phiên bản** (`tên==x.y.z`) vào `requirements.txt`. Đừng dùng `pip freeze > requirements.txt`, vì lệnh đó ghi đè cả danh sách bằng hàng chục thư viện phụ.

## Chạy local (khi đã có code)

```bash
uvicorn app.main:app --reload    # Swagger UI: http://127.0.0.1:8000/docs
pytest
```

## Bảo mật

- Khóa ký check-in chỉ nằm trong `backend/.env`, **không** commit, không in ra log.
- Backend không giữ private key của người dùng và không tự đánh dấu "đã hoàn cọc" khi blockchain chưa xác nhận.
