# Business Rules

> Chuyển từ tài liệu **Task 2 — Business Rules** (bản 1.0, 14/11/2026, Trâm Anh). Nội dung gốc giữ nguyên; cột "Ghi chú" thêm các thay đổi sau 14/11, lấy từ `docs/plan/PLAN.tex` (bản 1.1) và `LOG.md`.

Các mã dưới đây là yêu cầu nghiệp vụ của bản MVP. Nhóm cần đánh dấu "Đã chốt" trước khi lập trình, đặc biệt đối với hạn mức QR và điều kiện hủy sự kiện.

## Quy tắc nghiệp vụ (BR-01 → BR-22)

| Mã | Nhóm | Quy tắc cần triển khai | Ghi chú sau 14/11 |
|---|---|---|---|
| BR-01 | Quyền tạo sự kiện | Chỉ ví organizer được phép tạo/quản trị sự kiện. | Chốt 18/11: danh sách ví được duyệt nằm trên contract (`isOrganizer`), Admin (`owner`) duyệt bằng `setOrganizer`. Mỗi organizer chỉ quản lý sự kiện của mình. |
| BR-02 | Dữ liệu sự kiện | Có start/end, registerDeadline, checkInStart/checkInEnd, qrTTL, deposit, capacity, payoutMode và fundWallet hợp lệ. | Tên thống nhất: `registrationDeadline`, `qrTtlSeconds`, `noShowRule`, `depositAmount`. Thêm `checkInSigner`. |
| BR-03 | Thời gian | registerDeadline ≤ eventStart; checkInStart < checkInEnd; finalize chỉ sau thời điểm đã chốt theo quy định. | Finalize sau `checkInEnd`. |
| BR-04 | Cọc | MVP cho phép 2–5 mock USDC; một mức cọc/sự kiện; phải hiển thị rõ trước khi ký. | Trên contract: 2 000 000 – 5 000 000 (6 chữ số thập phân). |
| BR-05 | Khóa chính sách | Sau lần đặt cọc đầu tiên, không cho thay đổi tiền cọc, thời gian check-in và cách chia no-show một cách đơn phương. | Contract không có hàm sửa sự kiện. |
| BR-06 | Đăng ký | Một địa chỉ ví đăng ký tối đa một lần/sự kiện; phải còn chỗ và còn hạn. | |
| BR-07 | Thanh toán | Chỉ ghi nhận REGISTERED khi chuyển ERC-20 thành công; không tin số dư local. | |
| BR-08 | Cửa sổ điểm danh | Organizer chọn checkInStart–checkInEnd từ lúc tạo sự kiện; ngoài khung không check-in. | |
| BR-09 | QR TTL tùy chỉnh | Organizer chọn qrTTL trong khoảng an toàn đề xuất 1–30 phút; giá trị này được công bố và khóa theo sự kiện. | `qrTtlSeconds` 60–1800. Thay cho "QR 5 phút cố định" trong Checklist. |
| BR-10 | Hết hạn chữ ký | deadline = min(issuedAt + qrTTL, checkInEnd); không chấp nhận chữ ký quá hạn. | `issuedAt` lấy theo thời gian block, không theo đồng hồ máy chủ. |
| BR-11 | Xác minh hiện diện | Chỉ nhân viên/organizer xác nhận trực tiếp tại sự kiện mới được cấp chứng thực check-in. | Không dùng một QR chung cho cả sự kiện. |
| BR-12 | Chống gian lận | Thông điệp ký gắn eventId, attendee, nonce, deadline; domain EIP-712 chứa chainId + verifyingContract. | Domain `("CommitmentStake", "1")`. |
| BR-13 | Chống replay | Một nonce/chữ ký chỉ dùng một lần; không hoàn tiền hai lần cho cùng khoản cọc. | Contract đánh dấu `usedNonce[eventId][nonce]`. |
| BR-14 | Hoàn tiền | Check-in hợp lệ hoàn đúng khoản cọc; cập nhật trạng thái và số dư an toàn trước/đồng bộ với chuyển token. | Hoàn ngay trong giao dịch `checkIn`, không chờ finalize. |
| BR-15 | Chốt sự kiện | Chỉ organizer/quyền hợp lệ gọi finalize sau thời điểm đủ điều kiện, tối đa một lần. | Đề xuất P-05: contract cho bất kỳ ai gọi sau `checkInEnd` để tiền không bị kẹt; giao diện chỉ hiện nút cho organizer. |
| BR-16 | Phân phối quỹ | EVENT_FUND hoặc ATTENDEE_SPLIT được chọn trước khi nhận cọc; không đổi sau đó. | |
| BR-17 | Claim | Ở chế độ chia người tham dự, mỗi ví đủ điều kiện claim tối đa một lần; xử lý rounding/dust công khai. | Mỗi người nhận `floor(quỹ / số người check-in)`; phần dư lẻ về ví quỹ. |
| BR-18 | Không người tham dự | Nếu attendance = 0, quỹ no-show chuyển ví quỹ theo chính sách fallback công bố trước. | |
| BR-19 | Hủy sự kiện | Hủy hợp lệ phải mở cơ chế hoàn toàn bộ cọc, kể cả khi không check-in; không giữ cọc như no-show. | Chỉ organizer của sự kiện, khi chưa finalize; mỗi người tự gọi `refundCancelled`. |
| BR-20 | Minh bạch | Ghi event logs cho tạo sự kiện, deposit, check-in, refund, finalize, claim, cancellation. | Danh sách log trong `shared/interfaces/ICommitmentPool.sol`; thêm `OrganizerUpdated`. |
| BR-21 | Bảo mật | Không lưu khóa bí mật organizer hay khóa ví người tham dự trong frontend, repository hoặc database. | Khóa ký check-in chỉ nằm trong `backend/.env` (hoặc biến bí mật trên máy chủ). |
| BR-22 | Mạng và token | Chỉ giao dịch demo trên Fuji và mock USDC; thông báo rõ không phải tiền thật hay sản phẩm thương mại. | |

## Ma trận trạng thái

| Đối tượng | Trạng thái | Chuyển trạng thái |
|---|---|---|
| Sự kiện | DRAFT → OPEN → FINALIZED | Organizer tạo/mở và chốt theo thời hạn. |
| Sự kiện | OPEN → CANCELLED | Hủy hợp lệ → hoàn toàn bộ cọc. |
| Đăng ký | NOT_REGISTERED → REGISTERED | Chuyển cọc thành công. |
| Đăng ký | REGISTERED → CHECKED_IN / REFUNDED | Check-in hợp lệ và hoàn cọc. |
| Đăng ký | REGISTERED → NO_SHOW | Hết thời gian check-in, chưa hoàn cọc; xác định lúc finalize. |
| Phần thưởng | ELIGIBLE → CLAIMED | Claim phần chia no-show tối đa một lần. |

> **Cập nhật (P-09):** trên contract, sự kiện chỉ có `OPEN`, `FINALIZED`, `CANCELLED` (bỏ `DRAFT`, tạo xong là mở). Vé có `NONE`, `REGISTERED`, `CHECKED_IN` (đã check-in = đã hoàn cọc), `CANCEL_REFUNDED`. "No-show" là vé còn `REGISTERED` sau `checkInEnd`. Giao diện dùng thêm nhãn `open` / `closed` / `ended` / `cancelled` do backend tính.

## Ví dụ kiểm thử tối thiểu

| Case | Dữ liệu đầu vào | Kỳ vọng |
|---|---|---|
| TC-01 | A đặt cọc 3 mock USDC | Đăng ký thành công; pool +3. |
| TC-02 | A gửi đăng ký lần 2 | Revert, không trừ cọc. |
| TC-03 | qrTTL = 10 phút; cấp lúc 08:05 | Hết hạn 08:15, hoặc sớm hơn nếu checkInEnd < 08:15. |
| TC-04 | Chữ ký đúng nhưng attendee khác ví | Revert. |
| TC-05 | Dùng lại chữ ký đã check-in | Revert. |
| TC-06 | B không đi; payoutMode = EVENT_FUND | Sau finalize, quỹ nhận 3 mock USDC. |
| TC-07 | Organizer hủy sự kiện | A và B có thể hoàn đầy đủ tiền cọc. |

Kịch bản kiểm thử toàn luồng đầy đủ (E-01 → E-23) ở mục 9.1 của `docs/plan/PLAN.tex`.

Ghi chú gốc: QR TTL 1–30 phút là khuyến nghị an toàn cho MVP, không phải quy định bắt buộc của UniHack. Có thể sửa khoảng cấu hình; cần bảo đảm deadline không vượt checkInEnd và không cấp chứng thực nếu chưa xác minh hiện diện.
