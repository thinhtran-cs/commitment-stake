// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ICommitmentPool} from "@shared/interfaces/ICommitmentPool.sol";

/// @title Commitment Stake: đặt cọc khi đăng ký sự kiện, check-in thì được hoàn cọc.
/// @notice Một contract chứa nhiều sự kiện. Tiền được theo dõi bằng biến đếm của từng sự kiện,
///         không dùng balanceOf(pool). Admin (owner) chỉ duyệt ví organizer, không có đường nào chạm vào tiền.
contract CommitmentPool is ICommitmentPool, EIP712, ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    bytes32 public constant CHECKIN_TYPEHASH =
        keccak256("CheckIn(uint256 eventId,address attendee,uint256 nonce,uint256 deadline)");
    uint256 public constant MIN_DEPOSIT = 2_000_000; // 2 mUSDC
    uint256 public constant MAX_DEPOSIT = 5_000_000; // 5 mUSDC
    uint32 public constant MIN_QR_TTL = 60; // 1 phút
    uint32 public constant MAX_QR_TTL = 1800; // 30 phút

    struct Ticket {
        TicketStatus status;
        bool claimed;
    }

    IERC20 public immutable token;
    uint256 public eventCount;
    mapping(address => bool) public isOrganizer;
    mapping(uint256 => mapping(uint256 => bool)) public usedNonce;

    mapping(uint256 => EventView) private _events;
    mapping(uint256 => mapping(address => Ticket)) private _tickets;
    mapping(uint256 => address[]) private _attendees;

    constructor(IERC20 token_) EIP712("CommitmentStake", "1") Ownable(msg.sender) {
        token = token_;
    }

    // ---------------------------------------------------------------- Phân quyền

    function setOrganizer(address account, bool approved) external onlyOwner {
        isOrganizer[account] = approved;
        emit OrganizerUpdated(account, approved);
    }

    // ---------------------------------------------------------------- Organizer

    function createEvent(EventConfig calldata cfg) external returns (uint256 eventId) {
        if (!isOrganizer[msg.sender]) revert NotApprovedOrganizer();
        _validate(cfg);

        eventId = ++eventCount;
        EventView storage e = _events[eventId];
        e.organizer = msg.sender;
        e.registrationDeadline = cfg.registrationDeadline;
        e.startTime = cfg.startTime;
        e.endTime = cfg.endTime;
        e.checkInStart = cfg.checkInStart;
        e.checkInEnd = cfg.checkInEnd;
        e.qrTtlSeconds = cfg.qrTtlSeconds;
        e.capacity = cfg.capacity;
        e.depositAmount = cfg.depositAmount;
        e.noShowRule = cfg.noShowRule;
        e.fundWallet = cfg.fundWallet;
        e.checkInSigner = cfg.checkInSigner;
        // status mặc định là OPEN (giá trị 0)

        emit EventCreated(eventId, msg.sender);
    }

    /// Chỉ organizer của sự kiện, khi sự kiện còn OPEN (chưa finalize). Thu hồi quyền không ảnh hưởng hàm này.
    function cancelEvent(uint256 eventId) external {
        EventView storage e = _openEvent(eventId);
        if (msg.sender != e.organizer) revert NotEventOrganizer();
        e.status = EventStatus.CANCELLED;
        emit EventCancelled(eventId);
    }

    // ---------------------------------------------------------------- Attendee

    function register(uint256 eventId) external nonReentrant {
        EventView storage e = _openEvent(eventId);
        if (block.timestamp > e.registrationDeadline) revert RegistrationClosed();
        Ticket storage t = _tickets[eventId][msg.sender];
        if (t.status != TicketStatus.NONE) revert AlreadyRegistered();
        if (e.registeredCount >= e.capacity) revert EventFull();

        t.status = TicketStatus.REGISTERED;
        e.registeredCount++;
        _attendees[eventId].push(msg.sender);
        emit Registered(eventId, msg.sender);

        token.safeTransferFrom(msg.sender, address(this), e.depositAmount);
    }

    /// Kiểm tra theo đúng thứ tự PLAN mục 4.3, đổi trạng thái rồi mới hoàn cọc.
    function checkIn(uint256 eventId, uint256 nonce, uint256 deadline, bytes calldata signature) external nonReentrant {
        EventView storage e = _openEvent(eventId);
        Ticket storage t = _tickets[eventId][msg.sender];
        if (t.status != TicketStatus.REGISTERED) revert NotRegistered();
        if (block.timestamp < e.checkInStart || block.timestamp > e.checkInEnd) revert CheckInNotOpen();
        if (block.timestamp > deadline) revert SignatureExpired();
        if (deadline > e.checkInEnd || deadline > block.timestamp + e.qrTtlSeconds) revert DeadlineTooFar();
        if (usedNonce[eventId][nonce]) revert NonceAlreadyUsed();

        // attendee = msg.sender nên chữ ký cấp cho ví khác sẽ khôi phục ra một địa chỉ khác.
        (address signer, ECDSA.RecoverError err,) =
            ECDSA.tryRecover(hashCheckIn(eventId, msg.sender, nonce, deadline), signature);
        if (err != ECDSA.RecoverError.NoError || signer != e.checkInSigner) revert InvalidSignature();

        usedNonce[eventId][nonce] = true;
        t.status = TicketStatus.CHECKED_IN;
        e.checkedInCount++;
        emit CheckedIn(eventId, msg.sender, nonce);

        token.safeTransfer(msg.sender, e.depositAmount);
    }

    /// Ai cũng gọi được sau checkInEnd (P-05), đúng một lần.
    /// EVENT_FUND: toàn bộ quỹ no-show về fundWallet.
    /// ATTENDEE_SPLIT: mỗi người check-in tự claim floor(quỹ / số người check-in); phần dư lẻ về fundWallet.
    ///                 Không ai check-in thì toàn bộ quỹ về fundWallet.
    function finalize(uint256 eventId) external nonReentrant {
        EventView storage e = _openEvent(eventId);
        if (block.timestamp <= e.checkInEnd) revert TooEarlyToFinalize();

        uint256 pool = uint256(e.registeredCount - e.checkedInCount) * e.depositAmount;
        uint256 share;
        if (e.noShowRule == NoShowRule.ATTENDEE_SPLIT && e.checkedInCount > 0) {
            share = pool / e.checkedInCount;
        }
        uint256 toFund = pool - share * e.checkedInCount;

        e.status = EventStatus.FINALIZED;
        e.noShowPool = pool;
        e.sharePerAttendee = share;
        emit Finalized(eventId, pool, share);

        if (toFund > 0) token.safeTransfer(e.fundWallet, toFund);
    }

    function claim(uint256 eventId) external nonReentrant {
        EventView storage e = _getEvent(eventId);
        if (e.status != EventStatus.FINALIZED) revert NotFinalized();
        Ticket storage t = _tickets[eventId][msg.sender];
        if (e.sharePerAttendee == 0 || t.status != TicketStatus.CHECKED_IN) revert NotEligible();
        if (t.claimed) revert AlreadyClaimed();

        t.claimed = true;
        e.claimedCount++;
        emit Claimed(eventId, msg.sender, e.sharePerAttendee);

        token.safeTransfer(msg.sender, e.sharePerAttendee);
    }

    /// Sau khi sự kiện bị hủy, mỗi vé còn REGISTERED tự lấy lại đủ cọc.
    /// Người đã check-in thì đã được hoàn lúc check-in nên không hoàn lần nữa.
    function refundCancelled(uint256 eventId) external nonReentrant {
        EventView storage e = _getEvent(eventId);
        if (e.status != EventStatus.CANCELLED) revert NotEligible();
        Ticket storage t = _tickets[eventId][msg.sender];
        if (t.status != TicketStatus.REGISTERED) revert NotRegistered();

        t.status = TicketStatus.CANCEL_REFUNDED;
        emit CancelRefunded(eventId, msg.sender);

        token.safeTransfer(msg.sender, e.depositAmount);
    }

    // ---------------------------------------------------------------- View

    function getEvent(uint256 eventId) external view returns (EventView memory) {
        return _getEvent(eventId);
    }

    function ticketOf(uint256 eventId, address attendee) external view returns (TicketStatus status, bool claimed) {
        Ticket storage t = _tickets[eventId][attendee];
        return (t.status, t.claimed);
    }

    function getAttendees(uint256 eventId) external view returns (address[] memory) {
        return _attendees[eventId];
    }

    function hashCheckIn(uint256 eventId, address attendee, uint256 nonce, uint256 deadline)
        public
        view
        returns (bytes32)
    {
        return _hashTypedDataV4(keccak256(abi.encode(CHECKIN_TYPEHASH, eventId, attendee, nonce, deadline)));
    }

    // ---------------------------------------------------------------- Nội bộ

    function _getEvent(uint256 eventId) private view returns (EventView storage) {
        if (eventId == 0 || eventId > eventCount) revert EventNotFound();
        return _events[eventId];
    }

    function _openEvent(uint256 eventId) private view returns (EventView storage e) {
        e = _getEvent(eventId);
        if (e.status != EventStatus.OPEN) revert EventNotOpen();
    }

    function _validate(EventConfig calldata cfg) private view {
        if (cfg.registrationDeadline <= block.timestamp) revert InvalidConfig("registrationDeadline in the past");
        if (cfg.registrationDeadline > cfg.startTime) revert InvalidConfig("registrationDeadline after startTime");
        if (cfg.endTime <= cfg.startTime) revert InvalidConfig("endTime not after startTime");
        if (cfg.checkInEnd <= cfg.checkInStart) revert InvalidConfig("checkInEnd not after checkInStart");
        // Người đăng ký sát hạn vẫn phải còn thời gian check-in, nếu không họ mất cọc oan.
        if (cfg.checkInEnd <= cfg.registrationDeadline) {
            revert InvalidConfig("checkInEnd not after registrationDeadline");
        }
        if (cfg.qrTtlSeconds < MIN_QR_TTL || cfg.qrTtlSeconds > MAX_QR_TTL) revert InvalidConfig("qrTtlSeconds");
        if (cfg.capacity == 0) revert InvalidConfig("capacity");
        if (cfg.depositAmount < MIN_DEPOSIT || cfg.depositAmount > MAX_DEPOSIT) revert InvalidConfig("depositAmount");
        if (cfg.fundWallet == address(0)) revert InvalidConfig("fundWallet");
        if (cfg.checkInSigner == address(0)) revert InvalidConfig("checkInSigner");
    }
}
