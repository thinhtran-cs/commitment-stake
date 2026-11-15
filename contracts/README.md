# contracts/

Smart contract Solidity, dùng **Foundry** để build, test và deploy. Phụ trách: **Huỳnh Như**.

## Cấu trúc dự kiến

```
contracts/
├── src/        # MockUSDC.sol, CommitmentPool.sol
├── test/       # CommitmentPool.t.sol
├── script/     # script deploy lên Fuji
├── lib/        # thư viện (OpenZeppelin) – git submodule do forge install tạo
└── foundry.toml
```

## Khởi tạo (chưa làm)

Thư mục này đã có sẵn các thư mục con, nên khi khởi tạo Foundry cần thêm `--force`:

```bash
cd contracts
forge init --force
forge install OpenZeppelin/openzeppelin-contracts
```

(Cờ của `forge` thay đổi theo phiên bản; kiểm tra `forge init --help` nếu lệnh báo lỗi.)

Sau đó xóa các file mẫu `Counter*` mà `forge init` tạo ra.

## Bàn giao cho frontend & backend

Sau mỗi lần deploy, cập nhật vào [`../shared/`](../shared/README.md):
- `shared/abi/*.json` — ABI của từng contract
- `shared/deployments/fuji.json` — địa chỉ contract, chainId, block deploy
