// Lấy dữ liệu sự kiện từ backend (metadata + số liệu backend đọc từ contract)
// và đổi sang dạng các component đang dùng.

import {
  getAttendees,
  getCheckInStatus,
  getEvents,
  getSession,
  issueCheckIn,
  login,
  saveEventMetadata,
} from './backendApi'
import { signMessage } from './blockchainService'
import { BANNER_POOL } from '../data/mockData'
import { shortAddress } from '../utils/format'

// Giờ trong chuỗi ISO của backend đã theo múi giờ +07:00: "2026-11-21T19:30:00+07:00".
const datePart = (iso) => iso.slice(0, 10)
const timePart = (iso) => iso.slice(11, 16)

function toEvent(event) {
  return {
    id: String(event.eventId),
    eventId: event.eventId,
    title: event.hasMetadata
        ? event.title
        : `Event #${event.eventId}`,
    hasMetadata: event.hasMetadata,
    category: 'Workshop',
    description: event.description,
    date: datePart(event.startTime),
    startTime: timePart(event.startTime),
    endTime: timePart(event.endTime),
    venue: event.location || 'Location to be announced',
    organizer: { name: shortAddress(event.organizer) },
    organizerAddress: event.organizer,
    fundWallet: event.fundWallet,
    capacity: event.capacity,
    seatsLeft: event.seatsLeft,
    depositUsdc: Number(event.depositAmount),
    depositAmountRaw: event.depositAmountRaw,
    noShowRule: event.noShowRule,
    qrTtlSeconds: event.qrTtlSeconds,
    status: event.displayStatus, // open | closed | ended | cancelled (để hiển thị)
    onchainStatus: event.status, // OPEN | FINALIZED | CANCELLED (trên contract)
    registeredCount: event.registeredCount,
    checkedInCount: event.checkedInCount,
    registrationDeadline: event.registrationDeadline,
    checkInStart: event.checkInStart,
    checkInEnd: event.checkInEnd,
    checkInStartUnix: event.checkInStartUnix,
    checkInEndUnix: event.checkInEndUnix,
    banner: event.bannerUrl || BANNER_POOL[event.eventId % BANNER_POOL.length],
  }
}

function refundStatus(ticketStatus, event) {
  if (ticketStatus === 'CHECKED_IN' || ticketStatus === 'CANCEL_REFUNDED') return 'Refunded'
  if (event.onchainStatus === 'FINALIZED') return 'Forfeited'
  if (event.onchainStatus === 'CANCELLED') return 'Cancelled'
  return 'Pending'
}

function toAttendee(row, event) {
  return {
    id: `${event.id}:${row.address.toLowerCase()}`,
    eventId: event.id,
    name: shortAddress(row.address),
    wallet: row.address,
    depositUsdc: event.depositUsdc,
    depositStatus: 'Deposited',
    ticketStatus: row.status,
    checkedIn: row.status === 'CHECKED_IN',
    claimed: row.claimed,
    refundStatus: refundStatus(row.status, event),
  }
}

/** Sự kiện mới nhất trước. */
export async function fetchEvents() {
  return (await getEvents()).map(toEvent)
}

/** Danh sách ví đã đăng ký của mọi sự kiện (dữ liệu on-chain, công khai). */
export async function fetchAttendees(events) {
  const lists = await Promise.all(
    events.map(async (event) => (await getAttendees(event.eventId)).map((row) => toAttendee(row, event))),
  )
  return lists.flat()
}

/** Đăng nhập backend bằng chữ ký ví, chỉ khi chưa có phiên còn hạn. */
export async function ensureLogin(address) {
  if (getSession(address)) return
  await login(address, (message) => signMessage(message, address))
}

export async function saveMetadata(address, metadata) {
  await ensureLogin(address)
  return saveEventMetadata(address, metadata)
}

/** Organizer xin bằng chứng check-in (chữ ký EIP-712) cho một attendee đang đứng ở cổng. */
export async function issueProof(address, eventId, attendee) {
  await ensureLogin(address)
  return issueCheckIn(address, eventId, attendee)
}

/** Attendee lấy lại bằng chứng còn hạn (nút dự phòng khi không quét được QR). */
export async function fetchProof(eventId, attendee) {
  return (await getCheckInStatus(eventId, attendee)).proof
}
