# User Flow

> Chuyển từ tài liệu **Task 1 — User Flow** (bản 1.0, 14/11/2026, Trâm Anh). Nội dung gốc giữ nguyên; các điểm thay đổi sau ngày 14/11 được ghi trong khung "Cập nhật" và lấy từ `docs/plan/PLAN.tex` (bản 1.1) và `LOG.md`.

> **Cập nhật sau 14/11**
> - Phân quyền (Trâm Anh, 18/11): ba vai trò Attendee, Organizer, Admin. Chỉ ví được Admin duyệt mới tạo và quản lý sự kiện (thêm **Luồng 0**).
> - Tên trường thống nhất: `registrationDeadline`, `qrTtlSeconds`, `noShowRule` = `EVENT_FUND` | `ATTENDEE_SPLIT`.
> - Ở bước C2, bằng chứng check-in do backend ký bằng ví ký riêng (`checkInSigner`), sau khi organizer đăng nhập bằng ví và xác nhận người tham dự có mặt.
> - Ở bước D1, contract cho bất kỳ ai gọi `finalize` sau `checkInEnd` (đề xuất P-05, để tiền không bị kẹt); giao diện vẫn chỉ hiện nút cho organizer.

## Quyết định sản phẩm (mục 0 của tài liệu gốc)

| Nội dung | Đề xuất cho MVP |
|---|---|
| Mức đặt cọc | Organizer chọn 2–5 mock USDC cho một sự kiện; cố định sau khi có người đăng ký. |
| Thời gian check-in | Organizer đặt `checkInStart` và `checkInEnd` cho từng sự kiện. |
| Hiệu lực từng mã QR | Organizer cấu hình qrTTL (ví dụ 5, 10, 15 phút), có giới hạn an toàn; thời hạn thực = min(thời điểm cấp + qrTTL, checkInEnd). |
| Xác thực hiện diện | Organizer/nhân viên kiểm tra người tham dự tại cổng trước khi phát hành chữ ký check-in. |
| No-show | Chọn một trong hai chế độ trước khi mở đăng ký: chuyển quỹ sự kiện hoặc chia đều người tham dự có check-in. |
| Token | Mock USDC ERC-20 trên Fuji, không có giá trị tiền thật. |

## Vai trò

| Vai trò | Mục tiêu / quyền chính |
|---|---|
| Organizer | Tạo sự kiện; đặt chính sách cọc, cửa sổ check-in và QR TTL; xác nhận hiện diện; kết thúc sự kiện. |
| Attendee | Xem sự kiện; kết nối ví; đặt cọc; check-in; nhận refund; claim tiền được chia (nếu áp dụng). |
| System | Kiểm tra điều kiện, ghi trạng thái on-chain, bảo toàn tiền cọc và hiển thị lịch sử giao dịch. |
| Admin *(bổ sung 18/11)* | Duyệt hoặc thu hồi quyền Organizer. Không có quyền gì với tiền cọc. |

## Luồng 0 — Duyệt Organizer *(bổ sung 18/11)*

1. Người muốn làm organizer gửi địa chỉ ví (chỉ địa chỉ `0x…`, không bao giờ gửi khóa bí mật) cho Admin.
2. Admin gọi `setOrganizer(address, true)` trên contract.
3. Ví đó kết nối website: frontend đọc `isOrganizer` từ contract và hiện menu Organizer.
4. Thu hồi: `setOrganizer(address, false)`. Ví đó không tạo được sự kiện mới; sự kiện đã tạo vẫn chạy bình thường.

## Luồng A — Tạo sự kiện

- **A1.** Organizer kết nối ví đã được cấp quyền tạo sự kiện.
- **A2.** Nhập: tên, mô tả, thời gian bắt đầu/kết thúc, hạn đăng ký, tiền cọc, sức chứa, checkInStart, checkInEnd, qrTTL, chế độ no-show, ví quỹ (nếu cần).
- **A3.** Website kiểm tra dữ liệu hợp lệ; organizer xác nhận giao dịch `createEvent` trên Fuji.
- **A4.** Smart contract ghi eventId và quy tắc không thể tự ý thay đổi sau khi mở nhận cọc; metadata ngoài chuỗi được liên kết eventId.
- **A5.** Website hiển thị sự kiện OPEN cùng địa chỉ contract và quy tắc hoàn cọc.

## Luồng B — Đăng ký và đặt cọc

- **B1.** Attendee mở trang sự kiện, đọc chính sách no-show, kết nối ví Fuji.
- **B2.** Hệ thống kiểm tra sự kiện mở đăng ký, chưa hết chỗ, ví chưa tham gia và có đủ mock USDC + test AVAX trả phí.
- **B3.** Attendee xác nhận approve token (nếu cần) và register/deposit trên ví.
- **B4.** Smart contract nhận token, cập nhật trạng thái REGISTERED, phát sự kiện (event log).
- **B5.** Frontend chờ giao dịch xác nhận rồi hiển thị mã đăng ký/trạng thái. Nếu giao dịch thất bại, không đánh dấu đã đăng ký.

## Luồng C — Check-in và hoàn cọc

- **C1.** Trong checkInStart–checkInEnd, attendee đến địa điểm, đưa vé/địa chỉ ví để nhân viên xác minh hiện diện.
- **C2.** Organizer cấp bằng chứng check-in có chữ ký EIP-712: eventId, attendee, nonce, deadline; deadline = min(now + qrTTL, checkInEnd). QR chỉ mang bằng chứng này hoặc liên kết an toàn để nhận bằng chứng.
- **C3.** Attendee quét/nhận QR và xác nhận giao dịch `checkIn(signature, payload)` trên Fuji.
- **C4.** Contract kiểm tra đúng event, đúng địa chỉ ví, organizer signer hợp lệ, nonce chưa dùng, thời hạn còn hiệu lực, chưa hoàn cọc và trong cửa sổ check-in.
- **C5.** Contract đổi trạng thái CHECKED_IN và hoàn đúng số tiền cọc cho attendee; frontend hiển thị REFUNDED sau khi giao dịch xác nhận.

Phân biệt 2 thông số: "cửa sổ điểm danh" (ví dụ 08:00–09:30) là thời gian ban tổ chức cho phép check-in; "QR TTL" (ví dụ 10 phút) là thời gian một bằng chứng ký cụ thể còn dùng được. Không nên cho QR dùng suốt sự kiện vì tăng nguy cơ chuyển tiếp mã.

## Luồng D — Kết thúc và phân phối no-show

- **D1.** Sau checkInEnd và thời điểm kết thúc hợp lệ, organizer gọi `finalize`.
- **D2.** Smart contract chốt danh sách người check-in, tính quỹ còn lại từ các khoản cọc chưa hoàn; không thể finalize lần hai.
- **D3a.** Chế độ `EVENT_FUND`: quỹ no-show có thể được rút về ví quỹ chỉ định theo quyền hợp lệ.
- **D3b.** Chế độ `ATTENDEE_SPLIT`: người đã check-in được quyền claim phần chia theo công thức và quy tắc làm tròn được chốt trước.
- **D4.** Hệ thống hiển thị tổng cọc, tổng hoàn, quỹ no-show, tổng đã claim và số dư tồn.

## Luồng lỗi / ngoại lệ

| Tình huống | Phản hồi bắt buộc |
|---|---|
| Ví sai mạng / thiếu gas | Yêu cầu đổi sang Fuji, cấp test AVAX; chưa gửi giao dịch. |
| Hết chỗ / đóng đăng ký / đăng ký trùng | Từ chối register, không thu thêm cọc. |
| QR hết hạn / ngoài khung check-in | Từ chối; nhân viên có thể cấp bằng chứng mới khi còn trong cửa sổ. |
| QR giả / sai ví / dùng lại nonce | Contract từ chối; không refund. |
| Hủy sự kiện bởi organizer | Kích hoạt trạng thái CANCELLED và đường hoàn đủ cọc cho tất cả người đã đóng, không tính no-show. |
| Giao dịch pending hoặc lỗi mạng | Tra cứu trạng thái on-chain trước khi cho người dùng thử lại. |
| Không ai check-in | Không được chia cho mẫu số 0; áp dụng phương án dự phòng đã chốt khi tạo sự kiện. |
| Ví chưa được duyệt mở trang Organizer *(bổ sung 18/11)* | Ẩn menu, chặn trang; contract từ chối `createEvent`. |
