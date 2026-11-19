// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Giao diện CommitmentPool thống nhất giữa contract (Như), backend (Thịnh) và frontend (Trâm Anh)
/// @notice Gợi ý triển khai:
///   contract CommitmentPool is ICommitmentPool, EIP712("CommitmentStake", "1"), ReentrancyGuard, Ownable
/// Phần BẮT BUỘC khớp với backend: tên + kiểu các hàm view, tên + thứ tự trường của EventView,
/// thứ tự giá trị của 3 enum, và chuỗi kiểu EIP-712 của CheckIn.
/// Muốn đổi bất kỳ thứ gì ở trên thì báo cả nhóm và sửa backend/app/services/pool_abi.py cho khớp.
/// `owner()` lấy từ Ownable của OpenZeppelin nên không khai báo lại ở đây (tránh xung đột override).
interface ICommitmentPool {
    // Thứ tự giá trị enum là một phần của giao diện: backend đổi số 0, 1, 2... sang tên theo đúng thứ tự này.
    enum NoShowRule {
        EVENT_FUND,
        ATTENDEE_SPLIT
    }
    enum EventStatus {
        OPEN,
        FINALIZED,
        CANCELLED
    }
    enum TicketStatus {
        NONE,
        REGISTERED,
        CHECKED_IN,
        CANCEL_REFUNDED
    }

    /// Tham số của createEvent. Thời gian là Unix giây; tiền là đơn vị nhỏ nhất (3 mUSDC = 3_000_000).
    struct EventConfig {
        uint64 registrationDeadline; // <= startTime
        uint64 startTime;
        uint64 endTime; // > startTime
        uint64 checkInStart;
        uint64 checkInEnd; // > checkInStart
        uint32 qrTtlSeconds; // 60 .. 1800
        uint32 capacity; // >= 1
        uint256 depositAmount; // 2_000_000 .. 5_000_000
        NoShowRule noShowRule;
        address fundWallet; // != address(0); nhận tiền no-show (EVENT_FUND), phần dư lẻ, và khi không ai check-in
        address checkInSigner; // != address(0); lấy từ GET /config của backend
    }

    /// Dữ liệu getEvent trả về. Backend đọc theo TÊN trường, nên giữ đúng tên.
    struct EventView {
        address organizer;
        uint64 registrationDeadline;
        uint64 startTime;
        uint64 endTime;
        uint64 checkInStart;
        uint64 checkInEnd;
        uint32 qrTtlSeconds;
        uint32 capacity;
        uint256 depositAmount;
        NoShowRule noShowRule;
        address fundWallet;
        address checkInSigner;
        EventStatus status;
        uint32 registeredCount;
        uint32 checkedInCount;
        uint32 claimedCount;
        uint256 noShowPool; // tính lúc finalize
        uint256 sharePerAttendee; // ATTENDEE_SPLIT: floor(noShowPool / checkedInCount)
    }

    // ---- Event log (frontend đọc eventId từ EventCreated) ----
    event OrganizerUpdated(address indexed account, bool approved);
    event EventCreated(uint256 indexed eventId, address indexed organizer);
    event Registered(uint256 indexed eventId, address indexed attendee);
    event CheckedIn(uint256 indexed eventId, address indexed attendee, uint256 nonce);
    event Finalized(uint256 indexed eventId, uint256 noShowPool, uint256 sharePerAttendee);
    event Claimed(uint256 indexed eventId, address indexed attendee, uint256 amount);
    event EventCancelled(uint256 indexed eventId);
    event CancelRefunded(uint256 indexed eventId, address indexed attendee);

    // ---- Lỗi (frontend đổi tên lỗi thành câu tiếng Việt) ----
    error NotApprovedOrganizer();
    error NotEventOrganizer();
    error EventNotFound();
    error InvalidConfig(string reason);
    error EventNotOpen();
    error RegistrationClosed();
    error EventFull();
    error AlreadyRegistered();
    error NotRegistered();
    error CheckInNotOpen();
    error SignatureExpired();
    error DeadlineTooFar();
    error NonceAlreadyUsed();
    error InvalidSignature();
    error TooEarlyToFinalize();
    error NotFinalized();
    error NotEligible();
    error AlreadyClaimed();

    // ---- Phân quyền (PLAN mục 3.3) ----
    /// Chỉ owner (Admin). Thu hồi chỉ chặn tạo sự kiện MỚI; sự kiện cũ vẫn chạy.
    function setOrganizer(address account, bool approved) external;
    function isOrganizer(address account) external view returns (bool);

    // ---- Ghi (attendee/organizer tự gửi giao dịch từ ví) ----
    /// Chỉ ví isOrganizer. eventId bắt đầu từ 1 và tăng dần; eventCount() = id lớn nhất.
    function createEvent(EventConfig calldata cfg) external returns (uint256 eventId);
    function register(uint256 eventId) external;
    /// attendee = msg.sender. Điều kiện: checkInStart <= now <= checkInEnd; now <= deadline;
    /// deadline <= checkInEnd; deadline <= now + qrTtlSeconds; nonce chưa dùng; vé đang REGISTERED;
    /// người ký == checkInSigner của sự kiện. Đổi trạng thái TRƯỚC rồi mới chuyển token.
    function checkIn(uint256 eventId, uint256 nonce, uint256 deadline, bytes calldata signature) external;
    /// Ai cũng gọi được sau checkInEnd, đúng một lần.
    function finalize(uint256 eventId) external;
    function claim(uint256 eventId) external;
    /// Chỉ organizer của sự kiện, khi chưa finalize.
    function cancelEvent(uint256 eventId) external;
    function refundCancelled(uint256 eventId) external;

    // ---- Đọc (backend và frontend dùng) ----
    function eventCount() external view returns (uint256);
    function getEvent(uint256 eventId) external view returns (EventView memory);
    function ticketOf(uint256 eventId, address attendee) external view returns (TicketStatus status, bool claimed);
    function getAttendees(uint256 eventId) external view returns (address[] memory);
    function usedNonce(uint256 eventId, uint256 nonce) external view returns (bool);
    /// = _hashTypedDataV4(keccak256(abi.encode(CHECKIN_TYPEHASH, eventId, attendee, nonce, deadline))).
    /// Backend so giá trị này với digest Python để kiểm tra chữ ký khớp trên contract thật.
    function hashCheckIn(uint256 eventId, address attendee, uint256 nonce, uint256 deadline)
        external
        view
        returns (bytes32);
}
