# contracts/

Smart contract Solidity 0.8.24 (EVM `cancun`) + OpenZeppelin 5.1, build và test bằng **Foundry**. Phụ trách: **Huỳnh Như**.

| File | Nội dung |
|---|---|
| `src/MockUSDC.sol` | Token cọc `mUSDC` (6 chữ số thập phân). `mint` chỉ owner; `faucet()` ai cũng gọi: 10 mUSDC, mỗi ví một lần mỗi 24 giờ. |
| `src/CommitmentPool.sol` | Một contract chứa nhiều sự kiện: phân quyền organizer, đăng ký đặt cọc, check-in bằng chữ ký EIP-712, finalize, claim, hủy. Implement đúng [`shared/interfaces/ICommitmentPool.sol`](../shared/interfaces/ICommitmentPool.sol). |
| `test/` | 49 test Foundry: kịch bản E-01 → E-23 của PLAN, test chéo chữ ký Python, fuzz kiểm tra tổng tiền. |
| `script/Deploy.s.sol` | Deploy MockUSDC → CommitmentPool → duyệt sẵn ví organizer demo; ghi địa chỉ vào `shared/deployments/fuji.json`. |

## Bản deploy trên Fuji

| Contract | Địa chỉ | Admin (`owner`) |
|---|---|---|
| `MockUSDC` | `0xcAE31f188DFA760f32Fb2CF03cc99Ebac9b2e867` | `0x21868CcDB1A26E403Edf55f4A78777Bfb7802E03` |
| `CommitmentPool` | `0x6729ED19F1871805b9b787BAe1218E51D372501a` | `0x21868CcDB1A26E403Edf55f4A78777Bfb7802E03` |

Deploy ở block `61401811`; tx hash trong `../shared/deployments/fuji.json` và `broadcast/Deploy.s.sol/43113/run-latest.json`. Phần mã chạy của bytecode trên Fuji trùng với bản build từ repo; chỉ đoạn metadata ở cuối khác (mã băm file nguồn), nên nếu xác minh trên explorer có thể được "partial match".

## Cài đặt

```bash
curl -L https://foundry.paradigm.xyz | bash   # mở terminal mới rồi chạy tiếp
foundryup
```

Thư viện là git submodule trong `lib/`. Sau khi clone repo:

```bash
git submodule update --init --recursive
```

## Build và test

```bash
cd contracts
forge build
forge test            # thêm -vvv để xem chi tiết khi có test hỏng
```

`test/CheckInSignature.t.sol` đọc `shared/eip712/checkin-test-vector.json` (chữ ký do backend Python tạo) và gọi `checkIn` thật bằng chữ ký đó. Test này hỏng nghĩa là contract và backend đang lệch nhau từng byte EIP-712, phải báo Thịnh ngay.

## Quy tắc contract đang kiểm tra

| Hàm | Ai gọi | Điều kiện (lỗi khi sai) |
|---|---|---|
| `setOrganizer` | owner (Admin) | `OwnableUnauthorizedAccount` |
| `createEvent` | ví `isOrganizer` | `NotApprovedOrganizer`; cấu hình sai → `InvalidConfig(lý do)` (bảng dưới) |
| `register` | ai cũng được | sự kiện `OPEN` (`EventNotOpen`), chưa quá `registrationDeadline` (`RegistrationClosed`), chưa đăng ký (`AlreadyRegistered`), còn chỗ (`EventFull`), đã `approve` đủ (lỗi ERC-20 của OpenZeppelin) |
| `checkIn` | attendee | theo thứ tự: `EventNotOpen` → vé `REGISTERED` (`NotRegistered`) → trong khung check-in (`CheckInNotOpen`) → `now ≤ deadline` (`SignatureExpired`) → `deadline ≤ checkInEnd` và `≤ now + qrTtlSeconds` (`DeadlineTooFar`) → nonce chưa dùng (`NonceAlreadyUsed`) → người ký là `checkInSigner` và `attendee = msg.sender` (`InvalidSignature`). Đổi trạng thái rồi mới hoàn cọc. |
| `finalize` | **ai cũng được** (P-05) | sự kiện `OPEN`, `now > checkInEnd` (`TooEarlyToFinalize`); chỉ một lần |
| `claim` | attendee | đã finalize (`NotFinalized`), `ATTENDEE_SPLIT` có phần chia và vé `CHECKED_IN` (`NotEligible`), chưa claim (`AlreadyClaimed`) |
| `cancelEvent` | organizer của sự kiện | sự kiện `OPEN` (`EventNotOpen`), đúng organizer (`NotEventOrganizer`) |
| `refundCancelled` | attendee | sự kiện `CANCELLED` (`NotEligible`), vé còn `REGISTERED` (`NotRegistered`) |

`InvalidConfig` khi tạo sự kiện:

| Điều kiện | Lý do trả về |
|---|---|
| `registrationDeadline > now` | `registrationDeadline in the past` |
| `registrationDeadline ≤ startTime` | `registrationDeadline after startTime` |
| `endTime > startTime` | `endTime not after startTime` |
| `checkInEnd > checkInStart` | `checkInEnd not after checkInStart` |
| `checkInEnd > registrationDeadline` | `checkInEnd not after registrationDeadline` |
| `qrTtlSeconds` trong 60–1800 | `qrTtlSeconds` |
| `capacity ≥ 1` | `capacity` |
| `depositAmount` trong 2 000 000 – 5 000 000 | `depositAmount` |
| `fundWallet`, `checkInSigner` khác `0x0` | `fundWallet`, `checkInSigner` |

### Tiền đi đâu

- `register`: cọc vào pool. `checkIn`: hoàn đúng khoản cọc ngay trong giao dịch.
- `finalize`: quỹ no-show = `depositAmount × (số đăng ký − số check-in)`.
  - `EVENT_FUND`: chuyển hết về `fundWallet`.
  - `ATTENDEE_SPLIT`: mỗi người check-in tự `claim` `floor(quỹ / số người check-in)`; phần dư lẻ về `fundWallet` ngay lúc finalize. Không ai check-in thì toàn bộ quỹ về `fundWallet`.
- `cancelEvent` → mỗi vé còn `REGISTERED` tự `refundCancelled` đủ cọc. Người đã check-in thì đã được hoàn rồi.
- Mỗi sự kiện có biến đếm riêng; không dùng `balanceOf(pool)`. Admin **không có hàm nào chạm vào tiền** (R-07). Thu hồi quyền organizer chỉ chặn tạo sự kiện mới; sự kiện cũ vẫn check-in, finalize, hủy được (R-03).

### Quyết định Như chọn khi viết code

Những điểm tài liệu chưa ghi rõ:
- `createEvent` bắt `registrationDeadline` còn ở tương lai, và `checkInEnd > registrationDeadline`. Lý do: không thì người đăng ký sát hạn không còn thời gian check-in và mất cọc oan. Frontend nên kiểm tra trước hai điều kiện này.
- `finalize` cần `now > checkInEnd` (lớn hơn hẳn), vì đúng giây `checkInEnd` vẫn còn check-in được.
- `refundCancelled` khi sự kiện chưa hủy trả `NotEligible`, dùng lại lỗi có sẵn thay vì thêm lỗi mới vào giao diện chung.
- `getEvent` với id không tồn tại trả `EventNotFound`; `ticketOf` thì trả `NONE`.
- MockUSDC có `faucet()` theo đề xuất P-06, để reviewer tự lấy token.

## Deploy lên Fuji

1. Tạo `contracts/.env` từ `.env.example` (`forge` và `cast` tự đọc file này khi chạy trong `contracts/`). Lưu ví deploy vào keystore mã hóa của Foundry (**không** để khóa trong file nào):
   ```bash
   cast wallet import fuji-deployer --interactive
   ```
   Ví này cần test AVAX (faucet Fuji). Ví deploy trở thành **Admin** (`owner`).
2. Chạy thử, không gửi giao dịch:
   ```bash
   DEMO_ORGANIZERS=0xVíOrganizer1,0xVíOrganizer2 forge script script/Deploy.s.sol --rpc-url fuji --account fuji-deployer
   ```
3. Deploy thật: thêm `--broadcast` vào lệnh trên. Script tự ghi địa chỉ vào `shared/deployments/fuji.json`.
4. Điền `deployTx` và `deployBlock` trong `fuji.json`: lấy `hash` và `blockNumber` trong `broadcast/Deploy.s.sol/43113/run-latest.json` (ứng với 2 giao dịch đầu: MockUSDC rồi CommitmentPool).
5. Xuất ABI (chỉ cần làm lại khi đổi contract):
   ```bash
   forge inspect CommitmentPool abi --json > ../shared/abi/CommitmentPool.json
   forge inspect MockUSDC abi --json > ../shared/abi/MockUSDC.json
   ```
6. Báo Thịnh chạy `python -m scripts.check_chain` trong `backend/`, để so chữ ký Python với `hashCheckIn()` của contract thật.

Không bắt buộc: xác minh mã nguồn trên explorer (Routescan):
```bash
forge verify-contract <địa chỉ CommitmentPool> src/CommitmentPool.sol:CommitmentPool --chain-id 43113 \
  --verifier-url 'https://api.routescan.io/v2/network/testnet/evm/43113/etherscan' --etherscan-api-key verifyContract \
  --constructor-args $(cast abi-encode "constructor(address)" <địa chỉ MockUSDC>)
```

## Lệnh Admin thường dùng

```bash
# Duyệt / thu hồi organizer
cast send $POOL "setOrganizer(address,bool)" 0xVí true --rpc-url fuji --account fuji-deployer
# Cấp mUSDC cho ví demo (5 mUSDC)
cast send $USDC "mint(address,uint256)" 0xVí 5000000 --rpc-url fuji --account fuji-deployer
# Đọc
cast call $POOL "isOrganizer(address)(bool)" 0xVí --rpc-url fuji
cast call $POOL "eventCount()(uint256)" --rpc-url fuji
```

Mỗi lần deploy lại, `eventId` đếm lại từ 1 và cần cập nhật `shared/` rồi báo cả nhóm ngay.
