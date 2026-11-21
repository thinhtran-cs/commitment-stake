# Commitment Stake

> Đăng ký sự kiện có **đặt cọc mUSDC** trên Avalanche Fuji Testnet. Đến dự và check-in bằng QR ký số EIP-712 để nhận lại tiền cọc.
> UniHack 2026 · Topic #03

⚠️ **Dự án demo trên testnet.** Chỉ dùng token thử nghiệm MockUSDC (`mUSDC`), không có giá trị tiền thật, không phải sản phẩm tài chính thương mại và không có lợi suất (yield).

## Liên kết nộp bài

| Mục | Link |
|---|---|
| Demo website | https://commitment-stake.onrender.com |
| Backend API | https://commitment-stake-api.onrender.com ([`/docs`](https://commitment-stake-api.onrender.com/docs)) |
| Contract `CommitmentPool` (Fuji) | [`0x6729ED19F1871805b9b787BAe1218E51D372501a`](https://explorer-test.avax.network/c-chain/address/0x6729ED19F1871805b9b787BAe1218E51D372501a) |
| Contract `MockUSDC` (Fuji) | [`0xcAE31f188DFA760f32Fb2CF03cc99Ebac9b2e867`](https://explorer-test.avax.network/c-chain/address/0xcAE31f188DFA760f32Fb2CF03cc99Ebac9b2e867) |
| Pitch slides | https://canva.link/fqjp2rpk6sjgs5d |
| Video demo | https://drive.google.com/drive/folders/1RherpUWEp-j96rdelkjotw3G8am5JhCV |

## Vấn đề và giải pháp

Sự kiện miễn phí thường bị **no-show**: người đăng ký không đến, gây lãng phí chỗ ngồi, đồ ăn và chi phí tổ chức.

Commitment Stake yêu cầu người tham dự đặt một khoản cọc nhỏ (2–5 mUSDC) khi đăng ký:

1. **Organizer** (ví đã được duyệt) tạo sự kiện với mức cọc, sức chứa, hạn đăng ký, khung giờ check-in, thời hạn QR và quy tắc xử lý no-show.
2. **Attendee** kết nối ví, `approve` rồi `register`: tiền cọc nằm trong smart contract.
3. Tại cổng, nhân viên xác minh người thật có mặt rồi cấp **QR chứa chữ ký EIP-712**, chỉ dùng được cho đúng ví đó và trong vài phút. Attendee gửi `checkIn` và **được hoàn cọc ngay, đúng một lần**.
4. Sau giờ đóng check-in, bất kỳ ai cũng gọi được `finalize`. Tiền cọc của người vắng mặt xử lý theo quy tắc công bố từ lúc tạo sự kiện:
   - `EVENT_FUND`: chuyển về ví quỹ đã công bố;
   - `ATTENDEE_SPLIT`: chia đều cho người đã check-in, mỗi người tự `claim`. Phần dư lẻ, hoặc toàn bộ quỹ nếu không ai check-in, về ví quỹ.
5. Organizer hủy sự kiện thì mọi người tự lấy lại đủ cọc (`refundCancelled`).

Mọi bước cọc, hoàn, chia và hủy đều diễn ra **on-chain**, phát event log và kiểm chứng được trên explorer.

### Phân quyền

| Vai trò | Ai | Được làm gì |
|---|---|---|
| Attendee | Mọi ví | Đăng ký, đặt cọc, check-in, nhận hoàn cọc, claim |
| Organizer | Ví được Admin duyệt (`isOrganizer`) | Tạo sự kiện, cấp QR, hủy sự kiện của chính mình |
| Admin | Ví deploy contract (`owner`) | Duyệt hoặc thu hồi Organizer. **Không có hàm nào chạm vào tiền** |

Thu hồi quyền chỉ chặn tạo sự kiện mới; sự kiện đã tạo vẫn chạy bình thường để tiền cọc không bị kẹt.

## Kiến trúc

```
[Ví Core] ──ký giao dịch──► [Frontend React + Tailwind] ──REST──► [Backend FastAPI + SQLite]
                                     │                              • metadata sự kiện (off-chain)
                                     │                              • đăng nhập bằng chữ ký ví
                                     │                              • ký bằng chứng check-in EIP-712
                                     ▼                                (chỉ cho organizer của sự kiện)
                  [CommitmentPool + MockUSDC trên Avalanche Fuji]  ← nguồn sự thật về tiền
```

- **Contract** giữ tiền và mọi quy tắc. Mỗi sự kiện có biến đếm riêng, không dùng `balanceOf(pool)` để tính quỹ.
- **Backend chỉ đọc** blockchain: không gửi giao dịch, không giữ tiền, không giữ khóa của người dùng. Khóa riêng của backend chỉ dùng để ký giấy xác nhận có mặt. Contract kiểm tra chữ ký này bằng địa chỉ `checkInSigner` công bố trong từng sự kiện.
- **Frontend** cho người dùng tự ký mọi giao dịch bằng ví, đọc ABI và địa chỉ contract từ `shared/`.

## Bản deploy trên Fuji

| Contract | Địa chỉ | Giao dịch deploy |
|---|---|---|
| `MockUSDC` | `0xcAE31f188DFA760f32Fb2CF03cc99Ebac9b2e867` | [`0x6959d889…d05d`](https://explorer-test.avax.network/c-chain/tx/0x6959d889b2f6af8a83dfedcf3e2640246f4c959324a3bc978888fb111a35d05d) |
| `CommitmentPool` | `0x6729ED19F1871805b9b787BAe1218E51D372501a` | [`0xd60ab8a0…fee0`](https://explorer-test.avax.network/c-chain/tx/0xd60ab8a0292c415269c9f3e055599653bd536d7d72b1e10f3178754a47e6fee0) |

Deploy ở block `61401811`. Toàn bộ giao dịch deploy, kể cả `setOrganizer` cho các ví demo, nằm trong [`contracts/broadcast/`](contracts/broadcast/Deploy.s.sol/43113/run-latest.json). Địa chỉ và ABI dùng chung ở [`shared/`](shared/README.md).

## Cấu trúc repo

| Thư mục | Nội dung | Phụ trách |
|---|---|---|
| [`contracts/`](contracts/README.md) | Solidity 0.8.24 + Foundry: `MockUSDC`, `CommitmentPool`, 49 test, script deploy | Huỳnh Như |
| [`backend/`](backend/README.md) | FastAPI: API sự kiện, đăng nhập bằng ví, ký QR check-in, 83 test | Phúc Thịnh |
| [`frontend/`](frontend/README.md) | Website React + Vite + Tailwind | Trâm Anh |
| [`shared/`](shared/README.md) | Giao diện contract, ABI, địa chỉ deploy, dữ liệu test chéo chữ ký | Cả nhóm |
| [`docs/`](docs/README.md) | User flow, business rules, quyết định thiết kế, kịch bản kiểm thử, kế hoạch | Cả nhóm |

## Chạy thử

```bash
git clone --recurse-submodules https://github.com/thinhtran-cs/commitment-stake.git
cd commitment-stake
```

Mỗi phần có file cấu hình mẫu riêng (`contracts/.env.example`, `backend/.env.example`, `frontend/.env.example`). Sao chép thành `.env` **trong đúng thư mục đó**; không commit file `.env` thật.

| Phần | Cần cài | Lệnh nhanh | Chi tiết |
|---|---|---|---|
| Contract | [Foundry](https://getfoundry.sh/) | `cd contracts && forge test` | [`contracts/README.md`](contracts/README.md) |
| Backend | Python 3.12 | `cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements-dev.txt && pytest` | [`backend/README.md`](backend/README.md) |
| Frontend | Node.js LTS | xem README của frontend | [`frontend/README.md`](frontend/README.md) |

### Thử trên bản đã deploy

1. Cài [Core Wallet](https://core.app/), bật **Testnet Mode**.
2. Lấy test AVAX để trả phí giao dịch: [faucet Builder Hub](https://build.avax.network/console/primary-network/faucet) (chọn C-Chain) hoặc [faucet team1vn](https://team1vn.xyz/faucet.html).
3. Lấy mUSDC: hàm `faucet()` của MockUSDC cho mỗi ví 10 mUSDC, 24 giờ một lần. Trong Core, thêm token tùy chỉnh `0xcAE31f188DFA760f32Fb2CF03cc99Ebac9b2e867` để thấy số dư.
4. Vào [website](https://commitment-stake.onrender.com), bấm **Connect wallet**, chọn một sự kiện đang mở và đặt cọc như một attendee. Lần mở đầu có thể chờ khoảng 1 phút vì backend gói miễn phí đang "ngủ".

Chỉ ví đã được duyệt mới tạo được sự kiện. Muốn tự thử cả phía Organizer, hãy deploy một bản contract riêng theo [`contracts/README.md`](contracts/README.md): ví deploy là Admin và tự duyệt mình được.

## Kiểm thử

- **Contract:** 49 test Foundry. Bao gồm các kịch bản E-01 → E-23, một test dùng chữ ký do backend Python tạo để gọi `checkIn` thật, và một fuzz test chứng minh tổng tiền ra luôn bằng tổng tiền vào.
- **Backend:** 83 test pytest: ký EIP-712, đăng nhập, phân quyền, khung giờ, giới hạn tần suất, đọc contract, lỗi RPC.
- **Trên Fuji:** `python -m scripts.check_chain` xác nhận digest EIP-712 của backend bằng `hashCheckIn()` của contract thật.

Kết quả và tx hash: [`docs/TEST_CASES.md`](docs/TEST_CASES.md).

## Bảo mật và giới hạn của bản MVP

- Không có private key hay seed phrase nào trong repo. Khóa ký check-in chỉ nằm trong biến môi trường bí mật của máy chủ.
- Chữ ký check-in gắn với `eventId`, ví attendee, nonce dùng một lần và hạn dùng tối đa 30 phút; domain EIP-712 gắn với `chainId` và địa chỉ contract.
- Hàm chuyển tiền đều đổi trạng thái trước khi chuyển token và có `nonReentrant`; dùng `SafeERC20` của OpenZeppelin 5.1.
- **Giới hạn đã biết:**
  - Việc xác minh "có mặt" dựa vào organizer: ở chế độ `EVENT_FUND`, organizer hưởng tiền no-show nên có động cơ không cấp QR. Vì vậy nhóm khuyến nghị dùng `ATTENDEE_SPLIT`, và ví quỹ luôn được công khai trong sự kiện.
  - Backend chạy gói miễn phí của Render: "ngủ" khi không ai dùng, và xóa dữ liệu SQLite (mô tả sự kiện) mỗi lần deploy lại. Số liệu on-chain thì không mất.
  - Chưa có giao diện Admin; duyệt Organizer bằng `cast` hoặc explorer.

## Tài liệu

- [`docs/USER_FLOW.md`](docs/USER_FLOW.md): luồng người dùng.
- [`docs/BUSINESS_RULES.md`](docs/BUSINESS_RULES.md): quy tắc nghiệp vụ BR-01 → BR-22.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): các quyết định thiết kế đã chốt.
- [`docs/plan/`](docs/plan/): kế hoạch triển khai và tài liệu kiến thức nền (LaTeX + PDF).

## Quy trình làm việc

- Nhánh `main` chỉ nhận thay đổi qua **Pull Request**.
- Đặt tên nhánh: `feat/<mô-tả>`, `fix/<mô-tả>`, `docs/<mô-tả>`.
- Commit theo dạng: `feat(contracts): add register`, `fix(backend): ...`, `docs: ...`.
- **Tuyệt đối không commit** private key, seed phrase hay file `.env` thật.

## Đội ngũ

| Thành viên | Vai trò |
|---|---|
| Trâm Anh | UI/UX, frontend, tài liệu nghiệp vụ |
| Huỳnh Như | Smart contract, kiểm thử on-chain, deploy |
| Phúc Thịnh | Backend, QR EIP-712, tích hợp |

## License

[MIT](LICENSE)
