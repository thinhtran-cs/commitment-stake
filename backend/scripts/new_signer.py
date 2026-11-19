"""Tạo ví ký check-in mới và ghi khóa vào backend/.env (KHÔNG in khóa ra màn hình).

Chạy trong thư mục backend/:  python -m scripts.new_signer
Thêm --force để thay khóa cũ (các sự kiện đã tạo với địa chỉ cũ sẽ không check-in được nữa).
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys

from eth_account import Account

from app.config import BACKEND_DIR

ENV_FILE = BACKEND_DIR / ".env"
EXAMPLE_FILE = BACKEND_DIR / ".env.example"
KEY_LINE = re.compile(r"^QR_SIGNER_PRIVATE_KEY=(.*)$", re.MULTILINE)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true", help="ghi đè khóa đang có")
    args = parser.parse_args()

    if not ENV_FILE.exists():
        shutil.copyfile(EXAMPLE_FILE, ENV_FILE)
        print("Đã tạo backend/.env từ .env.example")
    text = ENV_FILE.read_text(encoding="utf-8")
    match = KEY_LINE.search(text)
    if match and match.group(1).strip() and not args.force:
        current = Account.from_key(match.group(1).strip()).address
        print(f"backend/.env đã có khóa ký check-in (địa chỉ {current}). Dùng --force nếu thật sự muốn thay.")
        return 1

    account = Account.create()
    line = f"QR_SIGNER_PRIVATE_KEY={account.key.to_0x_hex()}"
    text = KEY_LINE.sub(line, text) if match else text.rstrip("\n") + "\n" + line + "\n"
    ENV_FILE.write_text(text, encoding="utf-8")
    ENV_FILE.chmod(0o600)
    print(f"Đã ghi khóa mới vào backend/.env. Địa chỉ công khai của ví ký: {account.address}")
    print("Địa chỉ này là checkInSigner khi tạo sự kiện (frontend lấy tự động qua GET /config).")
    print("Ví ký KHÔNG cần AVAX và không được dùng cho việc gì khác.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
