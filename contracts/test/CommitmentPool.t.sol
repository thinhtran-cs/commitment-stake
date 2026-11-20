// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {ICommitmentPool} from "@shared/interfaces/ICommitmentPool.sol";
import {BaseTest} from "./BaseTest.sol";

/// Mã E-xx trong tên test là kịch bản ở PLAN mục 9.1.
contract CommitmentPoolTest is BaseTest {
    ICommitmentPool.NoShowRule internal constant FUND = ICommitmentPool.NoShowRule.EVENT_FUND;
    ICommitmentPool.NoShowRule internal constant SPLIT = ICommitmentPool.NoShowRule.ATTENDEE_SPLIT;

    // =========================================================== Phân quyền

    function test_E20_UnapprovedWalletCannotCreateEvent() public {
        vm.prank(carol);
        vm.expectRevert(ICommitmentPool.NotApprovedOrganizer.selector);
        pool.createEvent(_config(SPLIT));
    }

    function test_E21_OnlyAdminCanSetOrganizer() public {
        vm.prank(organizer);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, organizer));
        pool.setOrganizer(carol, true);
    }

    function test_SetOrganizerEmitsEvent() public {
        vm.expectEmit(address(pool));
        emit ICommitmentPool.OrganizerUpdated(carol, true);
        pool.setOrganizer(carol, true);
        assertTrue(pool.isOrganizer(carol));
    }

    function test_E22_RevokedOrganizerKeepsRunningOldEvent() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _register(bob, id);
        pool.setOrganizer(organizer, false);

        vm.prank(organizer);
        vm.expectRevert(ICommitmentPool.NotApprovedOrganizer.selector);
        pool.createEvent(_config(SPLIT));

        _warpToCheckIn(id);
        _checkIn(alice, id, 1);
        _warpAfterCheckIn(id);
        pool.finalize(id);
        vm.prank(alice);
        pool.claim(id);
        assertEq(usdc.balanceOf(alice), 2 * DEPOSIT);
    }

    function test_E22_RevokedOrganizerCanStillCancel() public {
        uint256 id = _create(SPLIT);
        pool.setOrganizer(organizer, false);
        vm.prank(organizer);
        pool.cancelEvent(id);
        assertEq(uint8(pool.getEvent(id).status), uint8(ICommitmentPool.EventStatus.CANCELLED));
    }

    // =========================================================== createEvent

    function test_E01_CreateEventStoresConfig() public {
        vm.expectEmit(address(pool));
        emit ICommitmentPool.EventCreated(1, organizer);
        uint256 id = _create(SPLIT);
        uint256 id2 = _create(FUND);

        assertEq(id, 1);
        assertEq(id2, 2);
        assertEq(pool.eventCount(), 2);
        ICommitmentPool.EventView memory e = pool.getEvent(id);
        ICommitmentPool.EventConfig memory c = _config(SPLIT);
        assertEq(e.organizer, organizer);
        assertEq(e.registrationDeadline, c.registrationDeadline);
        assertEq(e.startTime, c.startTime);
        assertEq(e.endTime, c.endTime);
        assertEq(e.checkInStart, c.checkInStart);
        assertEq(e.checkInEnd, c.checkInEnd);
        assertEq(e.qrTtlSeconds, TTL);
        assertEq(e.capacity, 50);
        assertEq(e.depositAmount, DEPOSIT);
        assertEq(uint8(e.noShowRule), uint8(SPLIT));
        assertEq(e.fundWallet, fund);
        assertEq(e.checkInSigner, signer);
        assertEq(uint8(e.status), uint8(ICommitmentPool.EventStatus.OPEN));
        assertEq(e.registeredCount, 0);
    }

    function test_GetEventUnknownIdReverts() public {
        vm.expectRevert(ICommitmentPool.EventNotFound.selector);
        pool.getEvent(0);
        vm.expectRevert(ICommitmentPool.EventNotFound.selector);
        pool.getEvent(1);
    }

    function test_CreateEventRejectsInvalidConfig() public {
        for (uint256 i = 0; i < 12; i++) {
            ICommitmentPool.EventConfig memory c = _config(SPLIT);
            if (i == 0) c.registrationDeadline = T0; // không còn trong tương lai
            if (i == 1) c.registrationDeadline = c.startTime + 1;
            if (i == 2) c.endTime = c.startTime;
            if (i == 3) c.checkInEnd = c.checkInStart;
            if (i == 4) c.checkInEnd = c.registrationDeadline;
            if (i == 5) c.qrTtlSeconds = 59;
            if (i == 6) c.qrTtlSeconds = 1801;
            if (i == 7) c.capacity = 0;
            if (i == 8) c.depositAmount = 1_999_999;
            if (i == 9) c.depositAmount = 5_000_001;
            if (i == 10) c.fundWallet = address(0);
            if (i == 11) c.checkInSigner = address(0);

            vm.prank(organizer);
            vm.expectPartialRevert(ICommitmentPool.InvalidConfig.selector);
            pool.createEvent(c);
        }
    }

    function test_CreateEventAcceptsBoundaryValues() public {
        ICommitmentPool.EventConfig memory c = _config(FUND);
        c.qrTtlSeconds = 60;
        c.depositAmount = 2_000_000;
        c.capacity = 1;
        c.registrationDeadline = c.startTime;
        _createWith(c);
        c.qrTtlSeconds = 1800;
        c.depositAmount = 5_000_000;
        _createWith(c);
        assertEq(pool.eventCount(), 2);
    }

    // =========================================================== register

    function test_E02_RegisterTakesDeposit() public {
        uint256 id = _create(SPLIT);
        usdc.mint(alice, DEPOSIT);
        vm.startPrank(alice);
        usdc.approve(address(pool), DEPOSIT);
        vm.expectEmit(address(pool));
        emit ICommitmentPool.Registered(id, alice);
        pool.register(id);
        vm.stopPrank();
        _register(bob, id);

        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(address(pool)), 2 * DEPOSIT);
        assertEq(pool.getEvent(id).registeredCount, 2);
        (ICommitmentPool.TicketStatus status, bool claimed) = pool.ticketOf(id, alice);
        assertEq(uint8(status), uint8(ICommitmentPool.TicketStatus.REGISTERED));
        assertFalse(claimed);
        address[] memory list = pool.getAttendees(id);
        assertEq(list.length, 2);
        assertEq(list[0], alice);
        assertEq(list[1], bob);
    }

    function test_E03_RegisterTwiceReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        usdc.mint(alice, DEPOSIT);
        vm.startPrank(alice);
        usdc.approve(address(pool), DEPOSIT);
        vm.expectRevert(ICommitmentPool.AlreadyRegistered.selector);
        pool.register(id);
        vm.stopPrank();
        assertEq(usdc.balanceOf(alice), DEPOSIT); // không bị trừ thêm
    }

    function test_E04_RegisterWithoutAllowanceReverts() public {
        uint256 id = _create(SPLIT);
        usdc.mint(alice, DEPOSIT);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(pool), 0, DEPOSIT)
        );
        pool.register(id);
        assertEq(pool.getEvent(id).registeredCount, 0);
    }

    function test_E04_RegisterWithoutBalanceReverts() public {
        uint256 id = _create(SPLIT);
        vm.startPrank(alice);
        usdc.approve(address(pool), DEPOSIT);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, alice, 0, DEPOSIT));
        pool.register(id);
        vm.stopPrank();
    }

    function test_E05_RegisterWhenFullReverts() public {
        ICommitmentPool.EventConfig memory c = _config(SPLIT);
        c.capacity = 1;
        uint256 id = _createWith(c);
        _register(alice, id);
        usdc.mint(bob, DEPOSIT);
        vm.startPrank(bob);
        usdc.approve(address(pool), DEPOSIT);
        vm.expectRevert(ICommitmentPool.EventFull.selector);
        pool.register(id);
        vm.stopPrank();
    }

    function test_E05_RegisterAfterDeadlineReverts() public {
        uint256 id = _create(SPLIT);
        vm.warp(pool.getEvent(id).registrationDeadline + 1);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.RegistrationClosed.selector);
        pool.register(id);
    }

    function test_RegisterUnknownEventReverts() public {
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.EventNotFound.selector);
        pool.register(7);
    }

    // =========================================================== checkIn

    function test_E06_CheckInRefundsDeposit() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _warpToCheckIn(id);

        vm.expectEmit(address(pool));
        emit ICommitmentPool.CheckedIn(id, alice, 42);
        _checkIn(alice, id, 42);

        assertEq(usdc.balanceOf(alice), DEPOSIT);
        assertEq(usdc.balanceOf(address(pool)), 0);
        assertEq(pool.getEvent(id).checkedInCount, 1);
        assertTrue(pool.usedNonce(id, 42));
        (ICommitmentPool.TicketStatus status,) = pool.ticketOf(id, alice);
        assertEq(uint8(status), uint8(ICommitmentPool.TicketStatus.CHECKED_IN));
    }

    function test_CheckInAtLastSecondOfWindow() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        vm.warp(pool.getEvent(id).checkInEnd); // deadline bị kẹp về đúng checkInEnd
        _checkIn(alice, id, 1);
        assertEq(usdc.balanceOf(alice), DEPOSIT);
    }

    function test_E07_ReusedProofReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _warpToCheckIn(id);
        uint256 deadline = _deadline(id);
        bytes memory sig = _sign(signerKey, id, alice, 1, deadline);
        vm.startPrank(alice);
        pool.checkIn(id, 1, deadline, sig);
        vm.expectRevert(ICommitmentPool.NotRegistered.selector);
        pool.checkIn(id, 1, deadline, sig);
        vm.stopPrank();
        assertEq(usdc.balanceOf(alice), DEPOSIT); // chỉ hoàn một lần
    }

    function test_UsedNonceRejectedForAnotherAttendee() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _register(bob, id);
        _warpToCheckIn(id);
        _checkIn(alice, id, 7);
        uint256 deadline = _deadline(id);
        bytes memory sig = _sign(signerKey, id, bob, 7, deadline);
        vm.prank(bob);
        vm.expectRevert(ICommitmentPool.NonceAlreadyUsed.selector);
        pool.checkIn(id, 7, deadline, sig);
    }

    function test_E08_ProofOfAnotherWalletReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _register(bob, id);
        _warpToCheckIn(id);
        uint256 deadline = _deadline(id);
        bytes memory aliceSig = _sign(signerKey, id, alice, 1, deadline);
        vm.prank(bob);
        vm.expectRevert(ICommitmentPool.InvalidSignature.selector);
        pool.checkIn(id, 1, deadline, aliceSig);
    }

    function test_E09_ExpiredProofReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _warpToCheckIn(id);
        uint256 deadline = _deadline(id);
        bytes memory sig = _sign(signerKey, id, alice, 1, deadline);
        vm.warp(deadline + 1);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.SignatureExpired.selector);
        pool.checkIn(id, 1, deadline, sig);

        _checkIn(alice, id, 2); // nhân viên cấp QR mới thì vẫn check-in được
        assertEq(usdc.balanceOf(alice), DEPOSIT);
    }

    function test_DeadlineLongerThanTtlReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _warpToCheckIn(id);
        uint256 deadline = block.timestamp + TTL + 1;
        bytes memory sig = _sign(signerKey, id, alice, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.DeadlineTooFar.selector);
        pool.checkIn(id, 1, deadline, sig);
    }

    function test_DeadlineAfterCheckInEndReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        vm.warp(pool.getEvent(id).checkInEnd - 60);
        uint256 deadline = block.timestamp + 120; // trong TTL nhưng vượt checkInEnd
        bytes memory sig = _sign(signerKey, id, alice, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.DeadlineTooFar.selector);
        pool.checkIn(id, 1, deadline, sig);
    }

    function test_E10_ProofFromOtherKeyReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _warpToCheckIn(id);
        (, uint256 otherKey) = makeAddrAndKey("attacker");
        uint256 deadline = _deadline(id);
        bytes memory sig = _sign(otherKey, id, alice, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.InvalidSignature.selector);
        pool.checkIn(id, 1, deadline, sig);
    }

    function test_MalformedSignatureReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _warpToCheckIn(id);
        uint256 deadline = _deadline(id);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.InvalidSignature.selector);
        pool.checkIn(id, 1, deadline, hex"1234");
    }

    function test_E11_CheckInOutsideWindowReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);

        vm.warp(pool.getEvent(id).checkInStart - 1);
        uint256 deadline = block.timestamp + TTL;
        bytes memory sig = _sign(signerKey, id, alice, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.CheckInNotOpen.selector);
        pool.checkIn(id, 1, deadline, sig);

        _warpAfterCheckIn(id);
        deadline = block.timestamp;
        sig = _sign(signerKey, id, alice, 2, deadline);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.CheckInNotOpen.selector);
        pool.checkIn(id, 2, deadline, sig);
    }

    function test_CheckInWithoutTicketReverts() public {
        uint256 id = _create(SPLIT);
        _warpToCheckIn(id);
        uint256 deadline = _deadline(id);
        bytes memory sig = _sign(signerKey, id, alice, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.NotRegistered.selector);
        pool.checkIn(id, 1, deadline, sig);
    }

    // =========================================================== finalize & claim

    function test_E13_FinalizeTooEarlyReverts() public {
        uint256 id = _create(SPLIT);
        vm.warp(pool.getEvent(id).checkInEnd); // vẫn còn trong khung check-in
        vm.expectRevert(ICommitmentPool.TooEarlyToFinalize.selector);
        pool.finalize(id);
    }

    function test_E14_EventFundSendsNoShowToFund() public {
        uint256 id = _create(FUND);
        _register(alice, id);
        _register(bob, id);
        _warpToCheckIn(id);
        _checkIn(alice, id, 1);
        _warpAfterCheckIn(id);

        vm.expectEmit(address(pool));
        emit ICommitmentPool.Finalized(id, DEPOSIT, 0);
        vm.prank(carol); // ai cũng gọi được (P-05)
        pool.finalize(id);

        assertEq(usdc.balanceOf(fund), DEPOSIT);
        assertEq(usdc.balanceOf(address(pool)), 0);
        ICommitmentPool.EventView memory e = pool.getEvent(id);
        assertEq(uint8(e.status), uint8(ICommitmentPool.EventStatus.FINALIZED));
        assertEq(e.noShowPool, DEPOSIT);
        assertEq(e.sharePerAttendee, 0);

        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.NotEligible.selector);
        pool.claim(id);
    }

    function test_E15_AttendeeSplitClaimOnce() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _register(bob, id);
        _warpToCheckIn(id);
        _checkIn(alice, id, 1);
        _warpAfterCheckIn(id);
        pool.finalize(id);

        vm.expectEmit(address(pool));
        emit ICommitmentPool.Claimed(id, alice, DEPOSIT);
        vm.prank(alice);
        pool.claim(id);
        assertEq(usdc.balanceOf(alice), 2 * DEPOSIT);
        assertEq(pool.getEvent(id).claimedCount, 1);
        (, bool claimed) = pool.ticketOf(id, alice);
        assertTrue(claimed);

        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.AlreadyClaimed.selector);
        pool.claim(id);
        vm.prank(bob); // vắng mặt thì không được chia
        vm.expectRevert(ICommitmentPool.NotEligible.selector);
        pool.claim(id);
        assertEq(usdc.balanceOf(address(pool)), 0);
    }

    function test_SplitRemainderGoesToFund() public {
        ICommitmentPool.EventConfig memory c = _config(SPLIT);
        c.depositAmount = 5_000_000;
        uint256 id = _createWith(c);
        address[4] memory people = [alice, bob, carol, makeAddr("dave")];
        for (uint256 i = 0; i < 4; i++) _register(people[i], id);
        _warpToCheckIn(id);
        for (uint256 i = 0; i < 3; i++) _checkIn(people[i], id, i);
        _warpAfterCheckIn(id);
        pool.finalize(id);

        // Quỹ 5_000_000 chia 3 người: mỗi người 1_666_666, dư 2 về fundWallet.
        assertEq(pool.getEvent(id).sharePerAttendee, 1_666_666);
        assertEq(usdc.balanceOf(fund), 2);
        for (uint256 i = 0; i < 3; i++) {
            vm.prank(people[i]);
            pool.claim(id);
        }
        assertEq(usdc.balanceOf(address(pool)), 0);
    }

    function test_E16_NobodyCheckedInSendsAllToFund() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _register(bob, id);
        _warpAfterCheckIn(id);
        pool.finalize(id);
        assertEq(usdc.balanceOf(fund), 2 * DEPOSIT);
        assertEq(pool.getEvent(id).sharePerAttendee, 0);
    }

    function test_EveryoneCheckedInLeavesNothingToClaim() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _warpToCheckIn(id);
        _checkIn(alice, id, 1);
        _warpAfterCheckIn(id);
        pool.finalize(id);
        assertEq(pool.getEvent(id).noShowPool, 0);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.NotEligible.selector);
        pool.claim(id);
    }

    function test_FinalizeTwiceReverts() public {
        uint256 id = _create(SPLIT);
        _warpAfterCheckIn(id);
        pool.finalize(id);
        vm.expectRevert(ICommitmentPool.EventNotOpen.selector);
        pool.finalize(id);
    }

    function test_ClaimBeforeFinalizeReverts() public {
        uint256 id = _create(SPLIT);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.NotFinalized.selector);
        pool.claim(id);
    }

    // =========================================================== Hủy sự kiện

    function test_E17_CancelRefundsEveryone() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _register(bob, id);

        vm.expectEmit(address(pool));
        emit ICommitmentPool.EventCancelled(id);
        vm.prank(organizer);
        pool.cancelEvent(id);

        for (uint256 i = 0; i < 2; i++) {
            address who = i == 0 ? alice : bob;
            vm.prank(who);
            pool.refundCancelled(id);
            assertEq(usdc.balanceOf(who), DEPOSIT);
            (ICommitmentPool.TicketStatus status,) = pool.ticketOf(id, who);
            assertEq(uint8(status), uint8(ICommitmentPool.TicketStatus.CANCEL_REFUNDED));
        }
        assertEq(usdc.balanceOf(address(pool)), 0);

        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.NotRegistered.selector);
        pool.refundCancelled(id); // hoàn lần hai
    }

    function test_CancelAfterSomeoneCheckedIn() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        _register(bob, id);
        _warpToCheckIn(id);
        _checkIn(alice, id, 1);
        vm.prank(organizer);
        pool.cancelEvent(id);

        vm.prank(alice); // đã được hoàn lúc check-in
        vm.expectRevert(ICommitmentPool.NotRegistered.selector);
        pool.refundCancelled(id);
        vm.prank(bob);
        pool.refundCancelled(id);
        assertEq(usdc.balanceOf(address(pool)), 0);
    }

    function test_E23_OtherOrganizerCannotCancel() public {
        uint256 id = _create(SPLIT);
        pool.setOrganizer(carol, true);
        vm.prank(carol);
        vm.expectRevert(ICommitmentPool.NotEventOrganizer.selector);
        pool.cancelEvent(id);
    }

    function test_CancelledEventBlocksOtherActions() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        vm.prank(organizer);
        pool.cancelEvent(id);

        vm.prank(bob);
        vm.expectRevert(ICommitmentPool.EventNotOpen.selector);
        pool.register(id);
        _warpToCheckIn(id);
        uint256 deadline = _deadline(id);
        bytes memory sig = _sign(signerKey, id, alice, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.EventNotOpen.selector);
        pool.checkIn(id, 1, deadline, sig);
        _warpAfterCheckIn(id);
        vm.expectRevert(ICommitmentPool.EventNotOpen.selector);
        pool.finalize(id);
    }

    function test_CannotCancelFinalizedEvent() public {
        uint256 id = _create(SPLIT);
        _warpAfterCheckIn(id);
        pool.finalize(id);
        vm.prank(organizer);
        vm.expectRevert(ICommitmentPool.EventNotOpen.selector);
        pool.cancelEvent(id);
    }

    function test_RefundWhenNotCancelledReverts() public {
        uint256 id = _create(SPLIT);
        _register(alice, id);
        vm.prank(alice);
        vm.expectRevert(ICommitmentPool.NotEligible.selector);
        pool.refundCancelled(id);
    }

    // =========================================================== Tổng tiền (E-19)

    /// Với mọi tổ hợp: số người, ai check-in, mức cọc, chế độ no-show, có hủy hay không,
    /// tổng tiền ra không vượt tổng tiền vào, và sau khi mọi người rút xong pool về đúng 0.
    /// Sự kiện thứ hai chạy song song để chắc tiền của các sự kiện không lẫn vào nhau.
    function testFuzz_E19_MoneyIsConserved(uint8 n, uint32 checkedMask, uint256 deposit, bool split, bool cancel)
        public
    {
        n = uint8(bound(n, 1, 12));
        deposit = bound(deposit, 2_000_000, 5_000_000);
        ICommitmentPool.EventConfig memory c = _config(split ? SPLIT : FUND);
        c.depositAmount = deposit;
        uint256 id = _createWith(c);
        uint256 other = _create(SPLIT);
        _register(makeAddr("bystander"), other);

        address[] memory people = new address[](n);
        for (uint256 i = 0; i < n; i++) {
            people[i] = makeAddr(string.concat("person", vm.toString(i)));
            _register(people[i], id);
        }
        _warpToCheckIn(id);
        for (uint256 i = 0; i < n; i++) {
            if (checkedMask & (1 << i) != 0) _checkIn(people[i], id, i);
        }

        if (cancel) {
            vm.prank(organizer);
            pool.cancelEvent(id);
        } else {
            _warpAfterCheckIn(id);
            pool.finalize(id);
        }
        bool hasShare = pool.getEvent(id).sharePerAttendee > 0;
        for (uint256 i = 0; i < n; i++) {
            (ICommitmentPool.TicketStatus status,) = pool.ticketOf(id, people[i]);
            vm.prank(people[i]);
            if (cancel && status == ICommitmentPool.TicketStatus.REGISTERED) pool.refundCancelled(id);
            else if (!cancel && hasShare && status == ICommitmentPool.TicketStatus.CHECKED_IN) pool.claim(id);
        }

        uint256 paidOut = usdc.balanceOf(fund);
        for (uint256 i = 0; i < n; i++) paidOut += usdc.balanceOf(people[i]);
        assertEq(paidOut, uint256(n) * deposit, "tien ra phai bang tien vao");
        assertEq(usdc.balanceOf(address(pool)), DEPOSIT, "chi con coc cua su kien kia");
    }
}
