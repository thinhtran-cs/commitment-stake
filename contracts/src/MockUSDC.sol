// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title Mock USDC cho demo trên Fuji. Không có giá trị thật.
/// @notice 6 chữ số thập phân như USDC thật: 3 mUSDC = 3_000_000.
contract MockUSDC is ERC20, Ownable {
    uint256 public constant FAUCET_AMOUNT = 10_000_000; // 10 mUSDC
    uint256 public constant FAUCET_COOLDOWN = 1 days;

    /// Lần cuối mỗi ví nhận từ faucet (Unix giây).
    mapping(address => uint256) public lastFaucetAt;

    error FaucetCooldown(uint256 availableAt);

    constructor() ERC20("Mock USDC", "mUSDC") Ownable(msg.sender) {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// Chỉ owner. Dùng để cấp token cho các ví demo.
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /// Ai cũng gọi được: nhận 10 mUSDC, mỗi ví một lần mỗi 24 giờ (P-06), để reviewer tự lấy token thử.
    function faucet() external {
        uint256 last = lastFaucetAt[msg.sender];
        if (last != 0 && block.timestamp < last + FAUCET_COOLDOWN) revert FaucetCooldown(last + FAUCET_COOLDOWN);
        lastFaucetAt[msg.sender] = block.timestamp;
        _mint(msg.sender, FAUCET_AMOUNT);
    }
}
