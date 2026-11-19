# Commitment Stake

> Đăng ký sự kiện có **đặt cọc mUSDC** trên Avalanche Fuji Testnet — đến dự và check-in bằng QR ký số EIP-712 để nhận lại tiền cọc.
> UniHack 2026 · Topic #03

⚠️ **Dự án demo trên testnet.** Chỉ dùng token thử nghiệm MockUSDC (`mUSDC`), không có giá trị tiền thật, không phải sản phẩm tài chính thương mại và không có lợi suất (yield).

## Vấn đề & giải pháp

Sự kiện miễn phí thường bị **no-show**: người đăng ký không đến, gây lãng phí chỗ ngồi, đồ ăn và chi phí tổ chức.

Commitment Stake yêu cầu người tham dự đặt một khoản cọc nhỏ khi đăng ký:

1. **Organizer** tạo sự kiện với mức cọc, sức chứa, hạn đăng ký, khung giờ check-in, thời hạn QR và quy tắc xử lý no-show.
2. **Attendee** kết nối ví và đặt cọc mUSDC vào smart contract.
3. Tại cổng, nhân viên xác minh người tham dự có mặt rồi cấp **QR chứa chữ ký EIP-712**; attendee dùng QR đó để check-in và **được hoàn cọc đúng một lần**.
4. Sau sự kiện, tiền cọc của người vắng mặt được xử lý theo quy tắc công bố từ trước (chuyển về quỹ sự kiện hoặc chia cho người đã tham dự).

Mọi giao dịch cọc / hoàn / phân phối diễn ra **on-chain** và có thể kiểm chứng trên explorer.

## Kiến trúc

```
[Ví người dùng] ──ký tx──► [Frontend React + Tailwind] ──REST──► [Backend FastAPI + SQLite]
                                    │                             • metadata sự kiện (off-chain)
                                    │                             • ký bằng chứng check-in EIP-712
                                    ▼
                  [CommitmentPool + MockUSDC trên Avalanche Fuji]   ← nguồn sự thật về tiền
```

## Cấu trúc repo

| Thư mục | Nội dung | Phụ trách |
|---|---|---|
| [`contracts/`](contracts/) | Smart contract Solidity (Foundry): `MockUSDC`, `CommitmentPool`, tests, script deploy | Huỳnh Như |
| [`frontend/`](frontend/) | Website React + Vite + Tailwind | Trâm Anh |
| [`backend/`](backend/) | API FastAPI, dịch vụ ký QR check-in | Phúc Thịnh |
| [`shared/`](shared/) | ABI và địa chỉ contract đã deploy — nguồn chung cho frontend & backend | Cả nhóm |
| [`docs/`](docs/) | User flow, business rules, test cases, wireframes | Cả nhóm |

## Công nghệ

- **Blockchain:** Avalanche Fuji C-Chain (chainId `43113`), Solidity `0.8.24`, OpenZeppelin 5.x, Foundry
- **Frontend:** React, Vite, Tailwind CSS
- **Backend:** Python 3.11+, FastAPI, SQLModel/SQLite, eth-account / web3.py
- **Ví:** Core Wallet (hoặc ví EVM tương thích)

## Bắt đầu nhanh

> 🚧 Đang phát triển — hướng dẫn chạy chi tiết sẽ được bổ sung khi từng phần hoàn thiện.

```bash
git clone https://github.com/thinhtran-cs/commitment-stake.git
cd commitment-stake
```

Mỗi phần có file cấu hình mẫu riêng: `contracts/.env.example`, `backend/.env.example`, `frontend/.env.example`. Sao chép thành `.env` **trong đúng thư mục đó** rồi điền giá trị; không commit file `.env` thật.

| Phần | Ngôn ngữ | Công cụ cần cài |
|---|---|---|
| `contracts/` | Solidity | [Foundry](https://getfoundry.sh/) (`forge`, `cast`, `anvil`) |
| `backend/` | Python 3.11+ | `venv` + `pip install -r requirements-dev.txt` |
| `frontend/` | JavaScript (React) | Node.js LTS + npm |

Hướng dẫn riêng cho từng phần nằm trong README của [`contracts/`](contracts/README.md), [`backend/`](backend/README.md) và [`frontend/`](frontend/README.md).

Giao diện contract đã thống nhất: [`shared/interfaces/ICommitmentPool.sol`](shared/interfaces/ICommitmentPool.sol).

## Thông tin mạng Fuji

| Thuộc tính | Giá trị |
|---|---|
| Network | Avalanche Fuji C-Chain |
| Chain ID | `43113` |
| RPC | `https://api.avax-test.network/ext/bc/C/rpc` |
| Explorer | https://explorer-test.avax.network/c-chain |
| Faucet test AVAX | https://team1vn.xyz/faucet.html |

## Liên kết nộp bài

| Mục | Link |
|---|---|
| Demo website | _đang cập nhật_ |
| Contract `CommitmentPool` (Fuji) | _đang cập nhật_ |
| Contract `MockUSDC` (Fuji) | _đang cập nhật_ |
| Pitch slides | _đang cập nhật_ |
| Video demo | _đang cập nhật_ |

## Quy trình làm việc

- Nhánh `main` chỉ nhận thay đổi qua **Pull Request**.
- Đặt tên nhánh: `feat/<mô-tả>`, `fix/<mô-tả>`, `docs/<mô-tả>`.
- Commit theo dạng: `feat(contracts): add register`, `fix(backend): ...`, `docs: ...`.
- **Tuyệt đối không commit** private key, seed phrase hay file `.env` thật.

## Đội ngũ

| Thành viên | Vai trò |
|---|---|
| Trâm Anh | UI/UX, frontend, tài liệu nghiệp vụ |
| Huỳnh Như | Smart contract, kiểm thử on-chain |
| Phúc Thịnh | Backend, QR EIP-712, tích hợp |

## License

[MIT](LICENSE)
