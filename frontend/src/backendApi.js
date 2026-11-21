// Gọi backend Commitment Stake (FastAPI). Viết bởi Thịnh để ghép frontend với backend.
// Không dùng thư viện ngoài. Chi tiết từng endpoint: backend/README.md, mục "API".
//
// Quy ước dữ liệu:
// - Số tiền: "3.00" để hiển thị, "...Raw" (chuỗi số nguyên) để gửi lên contract -> BigInt(depositAmountRaw).
// - nonce là CHUỖI vì số quá lớn so với Number của JavaScript -> luôn BigInt(nonce) khi gọi contract.
// - Lỗi: ném ApiError với `code` cố định (ví dụ NOT_REGISTERED) để giao diện đổi thành câu dễ hiểu.

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000').replace(/\/+$/, '')
const SESSION_KEY = 'commitment-stake.session'

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

// ---------- phiên đăng nhập (lưu theo tab, mất khi đóng tab) ----------

function readSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeSession(value) {
  try {
    if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value))
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // Trình duyệt chặn sessionStorage: vẫn chạy được, chỉ là phải đăng nhập lại khi tải lại trang.
  }
}

/** Token của đúng ví đang kết nối; đổi ví thì coi như chưa đăng nhập. */
export function getSession(address) {
  const session = readSession()
  if (!session || !address) return null
  if (session.address.toLowerCase() !== address.toLowerCase()) return null
  if (Date.parse(session.expiresAt) <= Date.now()) return null
  return session
}

// ---------- gọi HTTP ----------

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Không kết nối được backend. Kiểm tra mạng hoặc VITE_API_URL.')
  }

  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data?.error
    if (error) throw new ApiError(response.status, error.code, error.message)
    if (response.status === 422) throw new ApiError(422, 'VALIDATION_ERROR', 'Dữ liệu gửi lên không hợp lệ.')
    throw new ApiError(response.status, 'HTTP_ERROR', `Backend trả lỗi ${response.status}.`)
  }
  return data
}

function requireToken(address) {
  const session = getSession(address)
  if (!session) throw new ApiError(401, 'NOT_AUTHENTICATED', 'Cần đăng nhập bằng ví trước.')
  return session.token
}

// ---------- công khai ----------

export const getHealth = () => request('/health')

/** Có checkInSignerAddress: truyền vào createEvent làm checkInSigner. */
export const getConfig = () => request('/config')

/** organizer (tùy chọn): chỉ lấy sự kiện của ví này, dùng cho Organizer Dashboard. */
export const getEvents = (organizer) =>
  request(organizer ? `/events?organizer=${encodeURIComponent(organizer)}` : '/events')

export const getEvent = (eventId) => request(`/events/${eventId}`)
export const getEventStats = (eventId) => request(`/events/${eventId}/stats`)
export const getAttendees = (eventId) => request(`/events/${eventId}/attendees`)

export const getCheckInStatus = (eventId, attendee) =>
  request(`/checkin/status?eventId=${eventId}&attendee=${encodeURIComponent(attendee)}`)

// ---------- đăng nhập bằng ví ----------

/**
 * signMessage: hàm ký tin nhắn của wagmi, ví dụ
 *   const { signMessageAsync } = useSignMessage()
 *   await login(address, (message) => signMessageAsync({ message }))
 * Ký tin nhắn không tốn phí và không gửi giao dịch.
 */
export async function login(address, signMessage) {
  const challenge = await request(`/auth/challenge?address=${encodeURIComponent(address)}`)
  const signature = await signMessage(challenge.message)
  const session = await request('/auth/verify', {
    method: 'POST',
    body: { address, nonce: challenge.nonce, signature },
  })
  writeSession(session)
  return session
}

export async function logout() {
  const session = readSession()
  writeSession(null)
  if (session) await request('/auth/logout', { method: 'POST', token: session.token }).catch(() => {})
}

/** { address, isOrganizer, isAdmin } đọc từ contract. Chỉ để ẩn/hiện giao diện. */
export const getMe = (address) => request('/auth/me', { token: requireToken(address) })

// ---------- organizer ----------

/** Gọi SAU khi giao dịch createEvent đã được xác nhận và đã đọc eventId từ log EventCreated. */
export const saveEventMetadata = (address, { eventId, title, description = '', location = '', bannerUrl = null }) =>
  request('/events/metadata', {
    method: 'POST',
    token: requireToken(address),
    body: { eventId: Number(eventId), title, description, location, bannerUrl },
  })

/** Gọi SAU khi nhân viên đã nhìn tận mắt người tham dự. Trả về proof có checkInUrl để vẽ QR. */
export const issueCheckIn = (address, eventId, attendee) =>
  request('/checkin/issue', {
    method: 'POST',
    token: requireToken(address),
    body: { eventId: Number(eventId), attendee },
  })

// ---------- check-in phía attendee ----------

/** Đọc bằng chứng từ link QR (trang /checkin?eventId=...&attendee=...&nonce=...&deadline=...&signature=...). */
export function parseCheckInLink(search = window.location.search) {
  const params = new URLSearchParams(search)
  const proof = {
    eventId: params.get('eventId'),
    attendee: params.get('attendee'),
    nonce: params.get('nonce'),
    deadline: params.get('deadline'),
    signature: params.get('signature'),
  }
  if (Object.values(proof).some((value) => !value)) return null
  if (!/^0x[0-9a-fA-F]{130}$/.test(proof.signature)) return null
  return proof
}

/**
 * Tham số cho giao dịch checkIn, ví dụ với wagmi:
 *   writeContract({ address: pool, abi, functionName: 'checkIn', args: toCheckInArgs(proof) })
 * Phải kiểm tra ví đang kết nối == proof.attendee trước khi gửi, nếu không contract sẽ từ chối.
 */
export function toCheckInArgs(proof) {
  return [BigInt(proof.eventId), BigInt(proof.nonce), BigInt(proof.deadline), proof.signature]
}

/** Bằng chứng còn hạn không (theo đồng hồ máy; contract mới là bên quyết định cuối). */
export function proofSecondsLeft(proof) {
  return Math.max(0, Number(proof.deadline) - Math.floor(Date.now() / 1000))
}
