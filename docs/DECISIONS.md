# Quyết định thiết kế

Các quyết định đã chốt. Phần contract và backend **đã áp dụng trong code**; các dòng ghi *(frontend)* là quy ước để ghép giao diện. Mã `C-`, `P-`, `R-` trỏ về [`plan/PLAN.tex`](plan/PLAN.tex) (mục 3), mã `BR-` về [`BUSINESS_RULES.md`](BUSINESS_RULES.md).

## Phạm vi và tiền

| Quyết định | Lý do |
|---|---|
| Chỉ chạy trên Avalanche Fuji (chainId 43113), token cọc là MockUSDC 6 chữ số thập phân. Không tiền thật, không yield (C-01, BR-22). | Demo an toàn, giám khảo tự thử được. |
| Tiền luôn là số nguyên đơn vị nhỏ nhất (3 mUSDC = `3000000`). API trả cả `"3.00"` để hiển thị và `…Raw` để gửi contract. | Tránh sai số của số thực. |
| Cọc 2–5 mUSDC, một mức cho mỗi sự kiện (C-02, BR-04). | Theo tài liệu nghiệp vụ. |
| Một contract `CommitmentPool` chứa mọi sự kiện, không dùng factory. Quỹ tính bằng biến đếm của từng sự kiện, không dùng `balanceOf(pool)`. | Đơn giản, tiền các sự kiện không lẫn nhau. |
| Contract **không có hàm sửa sự kiện** (C-11, BR-05). | Cách chắc nhất để khóa chính sách sau khi có người đặt cọc. |

## Phân quyền (C-17, R-01 → R-09)

| Quyết định | Lý do |
|---|---|
| Ba vai trò: Attendee (mọi ví), Organizer (ví được duyệt), Admin (ví deploy, `Ownable`). | Chặn sự kiện rác hoặc sự kiện lừa thu cọc (BR-01). |
| Danh sách Organizer nằm **trên contract** (`isOrganizer`, `setOrganizer`). Backend và frontend chỉ đọc. | Một nguồn duy nhất; không ai vượt qua được bằng cách gọi thẳng contract. |
| Thu hồi quyền chỉ chặn tạo sự kiện mới; sự kiện cũ vẫn cấp QR, finalize, hủy được (R-03). | Không làm kẹt tiền cọc của attendee. |
| Admin không có hàm nào rút tiền, sửa sự kiện hay đổi kết quả (R-07). | Quyền tập trung ở mức tối thiểu. |
| Chưa có giao diện Admin; duyệt bằng `cast` hoặc explorer (R-02). Không làm ủy quyền cho nhân viên (R-05). | Đủ cho MVP. |

## Check-in và chữ ký EIP-712

| Quyết định | Lý do |
|---|---|
| Backend ký bằng một ví riêng chỉ dùng cho check-in; mỗi sự kiện công bố địa chỉ `checkInSigner` trên contract (P-03). | Nhân viên bấm một nút là có QR, không phải ký từng khách trên ví. |
| Domain `("CommitmentStake", "1", 43113, CommitmentPool)`, kiểu `CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)`. | Chữ ký chỉ dùng được cho đúng contract, đúng mạng, đúng ví. |
| Nonce ngẫu nhiên 128 bit, contract đánh dấu `usedNonce[eventId][nonce]` (P-04, BR-13). API trả nonce dạng **chuỗi**. | Chống dùng lại; JavaScript làm tròn số lớn hơn 2^53. |
| `deadline = min(thời gian block mới nhất + qrTtlSeconds, checkInEnd)`, lấy giờ từ blockchain chứ không từ đồng hồ máy chủ (BR-10). | Đồng hồ máy chủ chạy nhanh sẽ làm contract từ chối chữ ký vừa cấp. |
| TTL do organizer chọn, 60–1800 giây (C-04, BR-09). Bỏ "QR 5 phút cố định" của checklist. | Thống nhất theo tài liệu mới hơn. |
| Chỉ organizer **của đúng sự kiện** được xin QR, phải đăng nhập bằng chữ ký ví (EIP-191; challenge 5 phút, token 12 giờ, chỉ lưu mã băm). Có giới hạn tần suất và nhật ký cấp QR. | `/checkin/issue` không được public (BR-11). |
| QR là đường link tới trang `/checkin` của frontend kèm bằng chứng; *(frontend)* My Ticket nên có nút dự phòng lấy bằng chứng qua `/checkin/status` (P-11). | Camera điện thoại mở link bằng trình duyệt thường, nơi không có ví. |
| Hoàn cọc ngay trong giao dịch `checkIn`; đổi trạng thái trước rồi mới chuyển token (C-07, BR-14). | Người đến không phải chờ finalize. |

## Kết thúc, chia tiền, hủy

| Quyết định | Lý do |
|---|---|
| **Bất kỳ ai** gọi được `finalize` sau `checkInEnd`, đúng một lần; *(frontend)* chỉ hiện nút cho organizer (P-05, R-06). | Organizer quên gọi thì tiền không bị kẹt; kết quả do contract tính nên ai gọi cũng như nhau. |
| `EVENT_FUND`: quỹ no-show chuyển thẳng về `fundWallet` lúc finalize. `ATTENDEE_SPLIT`: mỗi người tự `claim` `floor(quỹ / số người check-in)`, phần dư lẻ về `fundWallet` (P-07, BR-17). | Không chuyển hàng loạt nên không lo tốn gas. |
| Không ai check-in: toàn bộ quỹ về `fundWallet` (C-09, BR-18). | Không chia cho 0. |
| Chỉ organizer của sự kiện hủy được, khi chưa finalize; mỗi vé còn `REGISTERED` tự `refundCancelled` (P-15, BR-19). | Người đã check-in đã được hoàn rồi. |
| Trạng thái sự kiện: `OPEN`, `FINALIZED`, `CANCELLED`, bỏ `DRAFT`. Nhãn giao diện `open` / `closed` / `ended` / `cancelled` do backend tính (P-09). | Ít trạng thái thì ít lỗi. |
| `ATTENDEE_SPLIT` là lựa chọn khuyến nghị; ví quỹ luôn công khai (P-12). | Ở `EVENT_FUND`, organizer hưởng tiền no-show nên có động cơ không cấp QR. |

## Ràng buộc thêm khi viết contract

| Quyết định | Lý do |
|---|---|
| `createEvent` yêu cầu hạn đăng ký ở tương lai và `checkInEnd` sau hạn đăng ký. | Người đăng ký sát hạn vẫn còn thời gian check-in, không mất cọc oan. |
| `finalize` cần `now > checkInEnd` (lớn hơn hẳn). | Đúng giây `checkInEnd` vẫn còn check-in được. |
| `capacity ≥ 1`; `register` từ chối khi đủ chỗ (P-08, BR-06). | Mẫu code gốc thiếu kiểm tra sức chứa. |
| MockUSDC có `faucet()`: 10 mUSDC, mỗi ví một lần mỗi 24 giờ; `mint` chỉ owner (P-06). | Giám khảo tự lấy token để thử. |

## Dữ liệu, API và vận hành

| Quyết định | Lý do |
|---|---|
| Một bộ tên trường cho cả nhóm: `registrationDeadline`, `qrTtlSeconds`, `noShowRule`, `depositAmount`… (P-01). | Ba tài liệu gốc gọi cùng một thứ bằng ba tên. |
| Backend chỉ **đọc** contract; số liệu lấy từ biến đếm và hàm view, không quét event log (P-10). Không đọc được chain thì trả `503 CHAIN_UNAVAILABLE`, không bịa số liệu. | RPC công khai giới hạn khoảng block khi quét log. |
| Metadata off-chain (tên, mô tả, địa điểm, banner) lưu theo cặp (địa chỉ pool, eventId). | Mỗi lần deploy lại eventId đếm lại từ 1. |
| ABI và địa chỉ contract dùng chung từ `shared/`; contract import thẳng `shared/interfaces/ICommitmentPool.sol`. | Ba phần không thể lệch nhau. |
| Lỗi API có dạng `{"error": {"code", "message"}}` với danh sách `code` cố định. | Frontend đổi `code` sang câu tiếng Việt. |
| CORS chỉ mở cho địa chỉ trong `CORS_ORIGINS`, không dùng `*`; token trong header, không dùng cookie. | Tránh CSRF. |
| Backend trên Render gói miễn phí; *(frontend)* trên dịch vụ web tĩnh (P-14). | Có link demo công khai, không tốn phí. |
| *(frontend)* Dùng `wagmi` + `viem` để nối ví và gọi contract (P-13). | Bộ thư viện phổ biến cho React. |
