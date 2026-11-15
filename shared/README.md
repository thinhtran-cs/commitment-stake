# shared/

Nguồn dữ liệu **chung** giữa contracts, backend và frontend, để mọi phần dùng cùng một ABI và địa chỉ contract.

| Đường dẫn | Nội dung | Ai cập nhật |
|---|---|---|
| `abi/MockUSDC.json` | ABI của MockUSDC | Huỳnh Như, sau mỗi lần thay đổi contract |
| `abi/CommitmentPool.json` | ABI của CommitmentPool | Huỳnh Như |
| `deployments/fuji.json` | Địa chỉ contract, chainId, block deploy | Người deploy |

ABI lấy từ trường `abi` trong `contracts/out/<Tên>.sol/<Tên>.json` sau khi `forge build`.

`deployments/fuji.json` chỉ chứa thông tin công khai — **không** đưa private key hay secret vào đây.
