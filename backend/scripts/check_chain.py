"""Kiểm tra backend đã nối đúng với CommitmentPool thật trên Fuji chưa.

Chạy trong thư mục backend/ sau mỗi lần Như deploy:  python -m scripts.check_chain
Kiểm tra: đúng mạng, địa chỉ có contract, ABI đọc được các hàm view, chữ ký Python khớp
hashCheckIn của contract, và các sự kiện có checkInSigner trùng ví ký của backend.
"""

from __future__ import annotations

import sys

from eth_account import Account

from app.config import ConfigError, load_settings
from app.services.chain import ChainError, RpcChain
from app.services.qr_signing import CheckInSigner, digest_of, build_typed_data, signable

OK, FAIL, WARN = "  [OK]  ", "  [LỖI] ", "  [CHÚ Ý]"


def main() -> int:
    try:
        settings = load_settings()
    except ConfigError as exc:
        print(FAIL, exc)
        return 1
    if settings.chain_mode != "rpc":
        print(FAIL, "Chưa có địa chỉ CommitmentPool (biến môi trường hoặc shared/deployments/fuji.json).")
        return 1

    errors = 0
    chain = RpcChain(settings)
    print(f"RPC: {settings.rpc_url}\nCommitmentPool: {settings.pool_address}\nABI: {chain.abi_source}\n")
    try:
        actual = chain.chain_id()
        if actual != settings.chain_id:
            print(FAIL, f"RPC đang ở chainId {actual}, cấu hình là {settings.chain_id}")
            return 1
        print(OK, f"chainId {actual}")
        if not chain.has_code(settings.pool_address):
            print(FAIL, "Địa chỉ CommitmentPool không có contract (sai địa chỉ hoặc sai mạng)")
            return 1
        print(OK, "có contract tại địa chỉ CommitmentPool")
        print(OK, f"owner (Admin) = {chain.owner()}")
        count = chain.event_count()
        print(OK, f"eventCount = {count}")
    except ChainError as exc:
        print(FAIL, exc)
        return 1

    signer = CheckInSigner(settings.signer_private_key) if settings.signer_private_key else None
    if signer is None:
        print(WARN, "chưa có QR_SIGNER_PRIVATE_KEY -> chạy: python -m scripts.new_signer")
        errors += 1
    else:
        print(OK, f"ví ký check-in của backend = {signer.address}")

    # Chữ ký Python phải khớp contract thật: so digest với hashCheckIn().
    probe = Account.create().address
    typed = build_typed_data(chain_id=settings.chain_id, verifying_contract=settings.pool_address, event_id=1,
                             attendee=probe, nonce=123456789, deadline=2_000_000_000)
    try:
        onchain = chain.hash_check_in(1, probe, 123456789, 2_000_000_000)
        if onchain == digest_of(signable(typed)):
            print(OK, "digest EIP-712 của Python == hashCheckIn() của contract")
        else:
            print(FAIL, "digest EIP-712 KHÔNG khớp hashCheckIn(): kiểm tra domain name/version và chuỗi kiểu CheckIn")
            errors += 1
    except ChainError as exc:
        print(WARN, f"không gọi được hashCheckIn() ({exc}); bỏ qua bước so digest")

    for event_id in range(1, count + 1):
        try:
            event = chain.get_event(event_id)
        except ChainError as exc:
            print(FAIL, f"sự kiện #{event_id}: {exc}")
            errors += 1
            continue
        line = f"sự kiện #{event_id}: {event.status}, {event.registered_count} đăng ký, signer {event.check_in_signer}"
        if signer and event.check_in_signer != signer.address:
            print(WARN, line + " -> KHÁC ví ký của backend, backend không cấp QR được cho sự kiện này")
        else:
            print(OK, line)

    print("\nKết quả:", "đạt" if errors == 0 else f"{errors} lỗi")
    return 0 if errors == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
