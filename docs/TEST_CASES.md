# Test Cases

Ba lớp kiểm thử:
1. **Foundry:** kiểm tra contract, chạy trên máy, không cần mạng.
2. **pytest:** kiểm tra backend, cũng không cần mạng.
3. **Toàn luồng trên Fuji:** bằng ví thật, có tx hash.

Mã E-xx là kịch bản ở mục 9.1 của [`plan/PLAN.tex`](plan/PLAN.tex).

## 1. Kiểm thử tự động

| Bộ test | Lệnh | Kết quả (21/11/2026) |
|---|---|---|
| Contract (Foundry) | `cd contracts && forge test` | **49/49 qua**, fuzz test tổng tiền chạy thêm 5 000 lần cũng qua |
| Backend (pytest) | `cd backend && pytest` | **83/83 qua** |
| Backend ↔ contract thật trên Fuji | `cd backend && python -m scripts.check_chain` | **Đạt**: đúng chainId 43113, có contract, ABI đọc được, digest EIP-712 của Python bằng `hashCheckIn()` của contract |

### Kịch bản E-xx đã có test tự động

| Mã | Tình huống | Kỳ vọng | Test |
|---|---|---|---|
| E-01 | Organizer đã duyệt tạo sự kiện | Lưu đúng cấu hình, eventId từ 1 | `test_E01_CreateEventStoresConfig` |
| — | Cấu hình sai (12 trường hợp) | `InvalidConfig` | `test_CreateEventRejectsInvalidConfig`, `test_CreateEventAcceptsBoundaryValues` |
| E-02 | Đặt cọc hợp lệ | Pool +3 mUSDC, vé `REGISTERED` | `test_E02_RegisterTakesDeposit` |
| E-03 | Đăng ký lần hai | `AlreadyRegistered`, không trừ thêm | `test_E03_RegisterTwiceReverts` |
| E-04 | Chưa `approve` / thiếu token | Lỗi ERC-20, không đăng ký | `test_E04_RegisterWithoutAllowanceReverts`, `test_E04_RegisterWithoutBalanceReverts` |
| E-05 | Hết chỗ / quá hạn | `EventFull` / `RegistrationClosed` | `test_E05_RegisterWhenFullReverts`, `test_E05_RegisterAfterDeadlineReverts` |
| E-06 | Check-in hợp lệ | Hoàn đúng 3 mUSDC, vé `CHECKED_IN` | `test_E06_CheckInRefundsDeposit`, `test_CheckInAtLastSecondOfWindow` |
| E-07 | Dùng lại QR | Từ chối, không hoàn lần hai | `test_E07_ReusedProofReverts`, `test_UsedNonceRejectedForAnotherAttendee` |
| E-08 | Ví B dùng QR của ví A | `InvalidSignature` | `test_E08_ProofOfAnotherWalletReverts` |
| E-09 | QR hết hạn | `SignatureExpired`; cấp QR mới thì được | `test_E09_ExpiredProofReverts`, `test_DeadlineLongerThanTtlReverts`, `test_DeadlineAfterCheckInEndReverts` |
| E-10 | Chữ ký từ khóa khác / chữ ký hỏng | `InvalidSignature` | `test_E10_ProofFromOtherKeyReverts`, `test_MalformedSignatureReverts` |
| E-11 | Ngoài khung giờ check-in | `CheckInNotOpen` | `test_E11_CheckInOutsideWindowReverts` |
| E-12 | Người không phải organizer xin QR | Backend từ chối, không ký | pytest `test_only_the_event_organizer_can_issue` |
| E-13 | `finalize` trước `checkInEnd` | `TooEarlyToFinalize` | `test_E13_FinalizeTooEarlyReverts` |
| E-14 | `EVENT_FUND` | Ví quỹ nhận cọc của người vắng | `test_E14_EventFundSendsNoShowToFund` |
| E-15 | `ATTENDEE_SPLIT` + `claim` | Nhận phần chia; claim lần hai bị từ chối | `test_E15_AttendeeSplitClaimOnce`, `test_SplitRemainderGoesToFund` |
| E-16 | Không ai check-in | Toàn bộ quỹ về ví quỹ, không chia cho 0 | `test_E16_NobodyCheckedInSendsAllToFund` |
| E-17 | Organizer hủy sự kiện | Mọi vé còn `REGISTERED` hoàn đủ | `test_E17_CancelRefundsEveryone`, `test_CancelAfterSomeoneCheckedIn` |
| E-19 | Tổng tiền ra / vào | Ra luôn bằng vào, sự kiện không lẫn tiền nhau | `testFuzz_E19_MoneyIsConserved` |
| E-20 | Ví chưa duyệt tạo sự kiện | `NotApprovedOrganizer` | `test_E20_UnapprovedWalletCannotCreateEvent` |
| E-21 | Ví không phải Admin gọi `setOrganizer` | `OwnableUnauthorizedAccount` | `test_E21_OnlyAdminCanSetOrganizer` |
| E-22 | Thu hồi quyền organizer | Không tạo được sự kiện mới; sự kiện cũ vẫn chạy | `test_E22_RevokedOrganizerKeepsRunningOldEvent`, `test_E22_RevokedOrganizerCanStillCancel`; pytest `test_revoked_organizer_still_runs_existing_event` |
| E-23 | Organizer khác hủy / xin QR | Từ chối | `test_E23_OtherOrganizerCannotCancel`; pytest `test_only_the_event_organizer_can_issue` |
| — | Chữ ký Python ↔ Solidity | Contract chấp nhận chữ ký do backend tạo | `test_PythonSignatureIsAcceptedByCheckIn`, `test_DigestMatchesBackend`, `test_TypehashMatchesBackend` |

E-18 (ví sai mạng hoặc hết AVAX) chỉ kiểm được trên giao diện, ở mục 3.

## 2. Deploy trên Fuji

| Bước | Tx hash |
|---|---|
| Deploy `MockUSDC` | [`0x6959d889b2f6af8a83dfedcf3e2640246f4c959324a3bc978888fb111a35d05d`](https://explorer-test.avax.network/c-chain/tx/0x6959d889b2f6af8a83dfedcf3e2640246f4c959324a3bc978888fb111a35d05d) |
| Deploy `CommitmentPool` | [`0xd60ab8a0292c415269c9f3e055599653bd536d7d72b1e10f3178754a47e6fee0`](https://explorer-test.avax.network/c-chain/tx/0xd60ab8a0292c415269c9f3e055599653bd536d7d72b1e10f3178754a47e6fee0) |
| `setOrganizer(0x8089…2554, true)` | [`0x7f23c6a597cbec37a3b106001d737b2e487bf6051cce40bd36c893fa71940b47`](https://explorer-test.avax.network/c-chain/tx/0x7f23c6a597cbec37a3b106001d737b2e487bf6051cce40bd36c893fa71940b47) |
| `setOrganizer(0x4590…D034, true)` | [`0xaeb1ff701752bca624c198243b9bcdf078ffec1f6cdd47cc101a1a5fc9fe27d7`](https://explorer-test.avax.network/c-chain/tx/0xaeb1ff701752bca624c198243b9bcdf078ffec1f6cdd47cc101a1a5fc9fe27d7) |
| `setOrganizer(0x2186…2E03, true)` | [`0x3d07cf5ce1710893ff99a7e0c863ec34fefae9cd12976cec81f7ba11faacf9a8`](https://explorer-test.avax.network/c-chain/tx/0x3d07cf5ce1710893ff99a7e0c863ec34fefae9cd12976cec81f7ba11faacf9a8) |

## 3. Toàn luồng trên Fuji bằng ví thật

Chạy ngày 21/11/2026 trên website (frontend gọi contract qua ví Core), sự kiện #1 "AI Workshop Demo": cọc 3 mUSDC, `ATTENDEE_SPLIT`, check-in 20:29–20:43, QR có hạn 5 phút.
Ví demo: Organizer `0x4590…D034`, Attendee A `0x32dc…a72A` (check-in), Attendee B `0xC849…1f2A` (vắng mặt).
Kết quả: ✅ đúng kỳ vọng, ❌ sai, ⬜ chưa chạy trên Fuji (vẫn đã có test Foundry ở mục 1).

| Mã | Thao tác | Kỳ vọng | Kết quả | Tx hash |
|---|---|---|---|---|
| E-01 | Organizer tạo sự kiện cọc 3 mUSDC | Hiện ở Explore, trạng thái Open | ✅ 20:28 | createEvent [`0xcb2af1ce…`](https://explorer-test.avax.network/c-chain/tx/0xcb2af1ce3bc24fc41e2af72f31593d95a9d142e9485dc75a495a2e71966abfd0) |
| E-02 | A và B `approve` + `register` | Mỗi ví giảm 3 mUSDC; 2 người đăng ký | ✅ 20:30, 20:32 | A: approve [`0x87616da4…`](https://explorer-test.avax.network/c-chain/tx/0x87616da40ea8729ca1956e0bdd00cf81a6b8abbca58f64d2dc9466f9e5f62475), register [`0xcd24a946…`](https://explorer-test.avax.network/c-chain/tx/0xcd24a94609cd9807b22483b8f783289c5979eb3df822d4972dbc7e47f313b766)<br>B: approve [`0x246d8e0f…`](https://explorer-test.avax.network/c-chain/tx/0x246d8e0f4c0940b5b234fa85d8823d4cff92eebc1e32b2fa3ec8bf1643f38d73), register [`0xd57e2b80…`](https://explorer-test.avax.network/c-chain/tx/0xd57e2b8049565708439da5a036440c2b973bb4fc8681aa50088a7c9496e581d0) |
| E-06 | Organizer cấp QR (chữ ký EIP-712) cho A; A check-in | A nhận lại 3 mUSDC ngay | ✅ 20:37, A: 7 → 10 mUSDC | checkIn [`0x203f4136…`](https://explorer-test.avax.network/c-chain/tx/0x203f4136de5f16e1faa64029199367c082568a5388c9e0e5270b88f1b6e5eca3) |
| — | B xin bằng chứng check-in khi chưa được organizer xác nhận | Không có bằng chứng, không check-in được | ✅ | — |
| E-07 | A dùng lại QR đó | Bị từ chối | ⬜ | |
| E-08 | B dùng QR của A | Bị từ chối | ⬜ | |
| E-09 | Check-in sau khi QR hết hạn | Bị từ chối; QR mới thì được | ⬜ | |
| E-14 | `finalize` ở `EVENT_FUND` | Ví quỹ nhận 3 mUSDC của B | ⬜ | |
| E-15 | `finalize` ở `ATTENDEE_SPLIT`; A `claim` | Quỹ no-show 3 mUSDC; A nhận thêm 3 mUSDC | ✅ 20:45, 20:46, A: 10 → 13 mUSDC | finalize [`0xae2395dd…`](https://explorer-test.avax.network/c-chain/tx/0xae2395ddcd0828a661915beb994686be974d500b72ab75b1ce92f7374c862abd), claim [`0x516de970…`](https://explorer-test.avax.network/c-chain/tx/0x516de970c24d42429cc051f215f91a186ba97b074db6b67410510273c1069bcd) |
| E-18 | Ví ở sai mạng hoặc hết AVAX | Giao diện yêu cầu đổi mạng / nạp AVAX, chưa gửi giao dịch | ⬜ | — |
| E-20 | Ví chưa duyệt mở `/organizer` | Không hiện menu; contract từ chối `createEvent` | ⬜ | |

Sau khi chốt: A 13 mUSDC, B 7 mUSDC, pool 0. Tổng tiền ra (3 hoàn + 3 chia) bằng tổng tiền vào (6 cọc).
