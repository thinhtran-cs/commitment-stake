# shared/

Nguồn dữ liệu **chung** giữa contracts, backend và frontend, để mọi phần dùng cùng một ABI và địa chỉ contract.

| Đường dẫn | Nội dung | Ai cập nhật |
|---|---|---|
| `abi/MockUSDC.json` | ABI của MockUSDC | Huỳnh Như, sau mỗi lần thay đổi contract |
| `abi/CommitmentPool.json` | ABI của CommitmentPool | Huỳnh Như |
| `deployments/fuji.json` | Địa chỉ contract, chainId, block deploy | Người deploy |
| `interfaces/ICommitmentPool.sol` | Giao diện contract đã thống nhất (hàm, struct, enum, event, lỗi) | Thịnh soạn, Như quyết định cuối |
| `eip712/checkin-test-vector.json` | Bộ dữ liệu test chéo chữ ký check-in Python ↔ Solidity | Backend sinh |

ABI lấy từ trường `abi` trong `contracts/out/<Tên>.sol/<Tên>.json` sau khi `forge build` (backend nhận cả file artifact đầy đủ lẫn file chỉ có mảng ABI).

`deployments/fuji.json` chỉ chứa thông tin công khai — **không** đưa private key hay secret vào đây. Backend tự đọc địa chỉ `CommitmentPool` từ file này: điền xong và khởi động lại là backend chuyển sang đọc contract thật.

## Giao diện `ICommitmentPool.sol`

Phần **bắt buộc khớp** với backend (`backend/app/services/pool_abi.py`):
- tên và kiểu các hàm view: `eventCount`, `getEvent`, `ticketOf`, `isOrganizer`, `getAttendees`, `hashCheckIn`, cùng `owner()` của `Ownable`;
- tên và thứ tự các trường của `EventView`;
- thứ tự giá trị của 3 enum `NoShowRule`, `EventStatus`, `TicketStatus`;
- domain EIP-712 `("CommitmentStake", "1")` và chuỗi kiểu `CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)`.

File đã được biên dịch thử với solc 0.8.24 + OpenZeppelin 5.1 cùng một contract `is ICommitmentPool, EIP712, ReentrancyGuard, Ownable`, không vướng lỗi override.

Đề nghị cho `CommitmentPool` (Như quyết định cuối; đổi điểm nào thì báo Thịnh sửa `pool_abi.py`):
- Thêm `hashCheckIn(eventId, attendee, nonce, deadline)` (một dòng `_hashTypedDataV4(...)`), để kiểm tra chữ ký Python khớp contract thật ngay sau khi deploy.
- `usedNonce` để `public`: `mapping(uint256 => mapping(uint256 => bool)) public usedNonce`.
- eventId bắt đầu từ 1; `eventCount()` = id lớn nhất.
- `finalize` ai cũng gọi được sau `checkInEnd`, để tiền không bị kẹt nếu organizer quên gọi.
- Script deploy gọi `setOrganizer` cho các ví organizer demo của nhóm.
- Sau khi deploy: điền `deployments/fuji.json`, chép ABI vào `abi/`.

## Test chéo chữ ký (`eip712/checkin-test-vector.json`)

File chứa domain, nội dung, `digest`, `signature` và địa chỉ `signer` do backend Python tạo (khóa ký ngẫu nhiên, đã bỏ — không có khóa nào trong repo). Test Foundry gợi ý cho `contracts/test/`:

```solidity
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

function test_PythonSignatureVector() public pure {
    bytes32 domainSeparator = keccak256(abi.encode(
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
        keccak256("CommitmentStake"), keccak256("1"), uint256(43113),
        0x5615dEB798BB3E4dFa0139dFa1b3D433Cc23b72f));
    bytes32 structHash = keccak256(abi.encode(
        keccak256("CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)"),
        uint256(1), 0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf,
        uint256(340282366920938463463374607431768211455), uint256(1795000600)));
    bytes32 digest = MessageHashUtils.toTypedDataHash(domainSeparator, structHash);
    assertEq(digest, 0x9aa6c15abd2e8d674e6ef31b255aa92876e382ac4db70d467f24065e4a46165d);
    bytes memory sig = hex"48ceb517fe52612ad93c88bc27673d2931013cdc621e173856e8163e028ff9f1530baaa02a1b61c8a86b67840da742ba1dd3da76690fbc703b6fc7a24772ac871b";
    assertEq(ECDSA.recover(digest, sig), 0x4a9553a6BEBf4D240C897c7161Bb5FD713f28e23);
}
```

Trong test, nên dùng chính hằng `CHECKIN_TYPEHASH` của `CommitmentPool` thay cho chuỗi gõ tay, để test bắt được lỗi gõ sai trong contract. Sau khi deploy lên Fuji, `python -m scripts.check_chain` (trong `backend/`) so `hashCheckIn()` của contract thật với digest của Python.
