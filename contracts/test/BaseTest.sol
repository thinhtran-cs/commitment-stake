// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockUSDC} from "../src/MockUSDC.sol";
import {CommitmentPool} from "../src/CommitmentPool.sol";
import {ICommitmentPool} from "@shared/interfaces/ICommitmentPool.sol";

/// Dữ liệu và hàm dùng chung cho các file test.
abstract contract BaseTest is Test {
    uint64 internal constant T0 = 1_800_000_000;
    uint256 internal constant DEPOSIT = 3_000_000; // 3 mUSDC
    uint32 internal constant TTL = 600; // 10 phút

    MockUSDC internal usdc;
    CommitmentPool internal pool;

    address internal organizer = makeAddr("organizer");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol"); // chưa được duyệt làm organizer
    address internal fund = makeAddr("fund");
    address internal signer;
    uint256 internal signerKey;

    function setUp() public virtual {
        vm.warp(T0);
        (signer, signerKey) = makeAddrAndKey("checkInSigner");
        usdc = new MockUSDC();
        pool = new CommitmentPool(usdc);
        pool.setOrganizer(organizer, true); // test contract là owner (Admin)
    }

    /// Sự kiện mẫu: đăng ký tới T0+1h, check-in T0+2h..T0+3h.
    function _config(ICommitmentPool.NoShowRule rule) internal view returns (ICommitmentPool.EventConfig memory) {
        return ICommitmentPool.EventConfig({
            registrationDeadline: T0 + 1 hours,
            startTime: T0 + 2 hours,
            endTime: T0 + 5 hours,
            checkInStart: T0 + 2 hours,
            checkInEnd: T0 + 3 hours,
            qrTtlSeconds: TTL,
            capacity: 50,
            depositAmount: DEPOSIT,
            noShowRule: rule,
            fundWallet: fund,
            checkInSigner: signer
        });
    }

    function _create(ICommitmentPool.NoShowRule rule) internal returns (uint256 id) {
        vm.prank(organizer);
        id = pool.createEvent(_config(rule));
    }

    function _createWith(ICommitmentPool.EventConfig memory cfg) internal returns (uint256 id) {
        vm.prank(organizer);
        id = pool.createEvent(cfg);
    }

    /// Cấp đủ token, approve rồi register.
    function _register(address who, uint256 id) internal {
        uint256 amount = pool.getEvent(id).depositAmount;
        usdc.mint(who, amount);
        vm.startPrank(who);
        usdc.approve(address(pool), amount);
        pool.register(id);
        vm.stopPrank();
    }

    function _sign(uint256 key, uint256 id, address attendee, uint256 nonce, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, pool.hashCheckIn(id, attendee, nonce, deadline));
        return abi.encodePacked(r, s, v);
    }

    /// Như backend: deadline = min(thời gian block + TTL, checkInEnd).
    function _deadline(uint256 id) internal view returns (uint256) {
        ICommitmentPool.EventView memory e = pool.getEvent(id);
        uint256 d = block.timestamp + e.qrTtlSeconds;
        return d < e.checkInEnd ? d : e.checkInEnd;
    }

    function _checkIn(address who, uint256 id, uint256 nonce) internal {
        uint256 deadline = _deadline(id);
        bytes memory sig = _sign(signerKey, id, who, nonce, deadline);
        vm.prank(who);
        pool.checkIn(id, nonce, deadline, sig);
    }

    function _warpToCheckIn(uint256 id) internal {
        vm.warp(pool.getEvent(id).checkInStart);
    }

    function _warpAfterCheckIn(uint256 id) internal {
        vm.warp(pool.getEvent(id).checkInEnd + 1);
    }
}
