# shared/

Nguồn dữ liệu **chung** giữa contracts, backend và frontend, để mọi phần dùng cùng một ABI và địa chỉ contract.

| Đường dẫn | Nội dung | Ai cập nhật |
|---|---|---|
| `abi/MockUSDC.json` | ABI của MockUSDC | Huỳnh Như, sau mỗi lần thay đổi contract |
| `abi/CommitmentPool.json` | ABI của CommitmentPool | Huỳnh Như |
| `deployments/fuji.json` | Địa chỉ contract, chainId, block deploy | Người deploy |
| `interfaces/ICommitmentPool.sol` | Giao diện contract đã thống nhất (hàm, struct, enum, event, lỗi) | Thịnh soạn, Như quyết định cuối |
| `eip712/checkin-test-vector.json` | Bộ dữ liệu test chéo chữ ký check-in Python ↔ Solidity | Backend sinh |

ABI xuất bằng `forge inspect <Tên> abi --json` trong `contracts/` (lệnh đầy đủ ở `contracts/README.md`). Backend nhận cả file chỉ có mảng ABI lẫn file artifact đầy đủ của Foundry.

`deployments/fuji.json` chỉ chứa thông tin công khai, **không** đưa private key hay secret vào đây. Backend tự đọc địa chỉ `CommitmentPool` từ file này: điền xong và khởi động lại là backend chuyển sang đọc contract thật.

## Giao diện `ICommitmentPool.sol`

Phần **bắt buộc khớp** với backend (`backend/app/services/pool_abi.py`):
- tên và kiểu các hàm view: `eventCount`, `getEvent`, `ticketOf`, `isOrganizer`, `getAttendees`, `hashCheckIn`, cùng `owner()` của `Ownable`;
- tên và thứ tự các trường của `EventView`;
- thứ tự giá trị của 3 enum `NoShowRule`, `EventStatus`, `TicketStatus`;
- domain EIP-712 `("CommitmentStake", "1")` và chuỗi kiểu `CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)`.

`contracts/src/CommitmentPool.sol` import thẳng file này, nên contract không thể lệch giao diện đã thống nhất. Đổi giao diện thì phải báo cả nhóm, sửa `backend/app/services/pool_abi.py`, xuất lại ABI và deploy lại.

## Bản deploy hiện tại (`deployments/fuji.json`)

| Contract | Địa chỉ |
|---|---|
| `MockUSDC` | `0xcAE31f188DFA760f32Fb2CF03cc99Ebac9b2e867` |
| `CommitmentPool` | `0x6729ED19F1871805b9b787BAe1218E51D372501a` |

Mỗi lần deploy lại, `eventId` đếm lại từ 1. Người deploy cập nhật `fuji.json` (script `contracts/script/Deploy.s.sol` tự ghi địa chỉ), xuất lại ABI nếu đổi code, rồi báo cả nhóm.

## Test chéo chữ ký (`eip712/checkin-test-vector.json`)

File chứa domain, nội dung, `digest`, `signature` và địa chỉ `signer` do backend Python tạo (khóa ký ngẫu nhiên, đã bỏ: không có khóa nào trong repo).

Bộ dữ liệu này đã được dùng trong `contracts/test/CheckInSignature.t.sol`: test đặt pool đúng địa chỉ `verifyingContract`, so typehash và digest, rồi gọi `checkIn` thật bằng chữ ký Python. Với bản deploy trên Fuji, `python -m scripts.check_chain` (trong `backend/`) so `hashCheckIn()` của contract thật với digest của Python.
