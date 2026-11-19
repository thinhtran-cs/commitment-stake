from __future__ import annotations

import sys

from eth_account import Account

from scripts import new_signer


def test_new_signer_writes_key_without_printing_it(tmp_path, monkeypatch, capsys):
    example = tmp_path / ".env.example"
    example.write_text("CHAIN_ID=43113\nQR_SIGNER_PRIVATE_KEY=\nCORS_ORIGINS=http://localhost:5173\n")
    env = tmp_path / ".env"
    monkeypatch.setattr(new_signer, "ENV_FILE", env)
    monkeypatch.setattr(new_signer, "EXAMPLE_FILE", example)
    monkeypatch.setattr(sys, "argv", ["new_signer"])

    assert new_signer.main() == 0
    text = env.read_text()
    key = [line for line in text.splitlines() if line.startswith("QR_SIGNER_PRIVATE_KEY=")][0].split("=", 1)[1]
    address = Account.from_key(key).address
    out = capsys.readouterr().out
    assert address in out and key[2:] not in out
    assert "CORS_ORIGINS=http://localhost:5173" in text and text.count("QR_SIGNER_PRIVATE_KEY=") == 1
    assert (env.stat().st_mode & 0o777) == 0o600

    # Chạy lần hai không ghi đè khóa đang dùng.
    assert new_signer.main() == 1
    assert env.read_text() == text
