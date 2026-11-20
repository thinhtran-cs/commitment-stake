// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {stdJson} from "forge-std/StdJson.sol";
import {MockUSDC} from "../src/MockUSDC.sol";
import {CommitmentPool} from "../src/CommitmentPool.sol";
import {ICommitmentPool} from "@shared/interfaces/ICommitmentPool.sol";
import {BaseTest} from "./BaseTest.sol";

/// Test chéo: chữ ký check-in do backend Python tạo (shared/eip712/checkin-test-vector.json)
/// phải được contract chấp nhận. Sai một byte trong domain hoặc chuỗi kiểu CheckIn là test này hỏng.
contract CheckInSignatureTest is BaseTest {
    using stdJson for string;

    string internal vector;

    function setUp() public override {
        vector = vm.readFile("../shared/eip712/checkin-test-vector.json");
        vm.chainId(vector.readUint(".domain.chainId")); // 43113 (Fuji)
        vm.warp(T0);
        // Đặt pool đúng địa chỉ verifyingContract của bộ dữ liệu mẫu. Đẩy nonce lên trước khi deploy
        // MockUSDC để token không rơi vào đúng địa chỉ đó (đó là địa chỉ deploy đầu tiên của test).
        address at = vector.readAddress(".domain.verifyingContract");
        vm.setNonce(address(this), 100);
        usdc = new MockUSDC();
        deployCodeTo("CommitmentPool.sol:CommitmentPool", abi.encode(usdc), at);
        pool = CommitmentPool(at);
        pool.setOrganizer(organizer, true);
    }

    /// Bộ dữ liệu ghi số lớn dạng chuỗi (nonce 128 bit), nên đọc chuỗi rồi đổi sang số.
    function _uint(string memory key) internal view returns (uint256) {
        return vm.parseUint(vector.readString(key));
    }

    function test_TypehashMatchesBackend() public view {
        assertEq(pool.CHECKIN_TYPEHASH(), vector.readBytes32(".checkInTypehash"));
        assertEq(pool.CHECKIN_TYPEHASH(), keccak256(bytes(vector.readString(".checkInTypeString"))));
    }

    function test_DigestMatchesBackend() public view {
        bytes32 digest = pool.hashCheckIn(
            _uint(".message.eventId"),
            vector.readAddress(".message.attendee"),
            _uint(".message.nonce"),
            _uint(".message.deadline")
        );
        assertEq(digest, vector.readBytes32(".digest"));
    }

    /// Đi trọn đường thật: tạo sự kiện với checkInSigner của backend, đăng ký, check-in bằng chữ ký Python.
    function test_PythonSignatureIsAcceptedByCheckIn() public {
        uint256 deadline = _uint(".message.deadline");
        address attendee = vector.readAddress(".message.attendee");
        uint256 nonce = _uint(".message.nonce");

        ICommitmentPool.EventConfig memory c = _config(ICommitmentPool.NoShowRule.ATTENDEE_SPLIT);
        c.checkInSigner = vector.readAddress(".signer");
        vm.warp(deadline - 1 days);
        c.registrationDeadline = uint64(deadline - 2 hours);
        c.checkInStart = uint64(deadline - 1 hours);
        c.checkInEnd = uint64(deadline + 1 hours);
        c.startTime = c.checkInStart;
        c.endTime = c.checkInEnd;
        uint256 id = _createWith(c);
        assertEq(id, _uint(".message.eventId"));
        _register(attendee, id);

        vm.warp(deadline - TTL); // chữ ký vừa được cấp, còn đúng TTL
        vm.prank(attendee);
        pool.checkIn(id, nonce, deadline, vector.readBytes(".signature"));
        assertEq(usdc.balanceOf(attendee), DEPOSIT);
    }
}
