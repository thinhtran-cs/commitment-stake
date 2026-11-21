import { getEvents } from './backendApi'
import { login, getMe } from './backendApi'
import { signMessage } from './blockchainService'
// Demo API layer.
// Replace these functions with FastAPI requests later.

import {
  BANNER_POOL,
  DEMO_ATTENDEES,
  DEMO_EVENTS,
  DEMO_WALLET,
} from '../data/mockData'

import { wait } from '../utils/wait'

// Fetch events

export async function fetchEvents() {
  const backendEvents = await getEvents()

  return backendEvents.map((event) => ({
    id: String(event.eventId),
    title: event.title || `Event #${event.eventId}`,
    category: 'Workshop',
    description: event.description || '',
    date: event.startTime.slice(0, 10),
    startTime: event.startTime.slice(11, 16),
    endTime: event.endTime.slice(11, 16),
    venue: event.location || 'To be announced',
    organizer: {
      name: event.organizer,
    },
    capacity: event.capacity,
    depositUsdc: Number(event.depositAmount),
    status:
      event.displayStatus === 'cancelled'
        ? 'ended'
        : event.displayStatus,
    banner: event.bannerUrl || BANNER_POOL[0],

    // Keep blockchain information for later integration
    eventId: event.eventId,
    depositAmountRaw: event.depositAmountRaw,
    organizerAddress: event.organizer,
    registeredCount: event.registeredCount,
    checkInStartUnix: event.checkInStartUnix,
    checkInEndUnix: event.checkInEndUnix,
  }))
}


// Fetch attendees
export async function fetchAttendees() {
  await wait(300)
  return structuredClone(DEMO_ATTENDEES)
}

// Create event
export async function createEventRequest(form) {
  await wait(900)

  return {
    id: `evt-${Date.now()}`,
    title: form.title.trim(),
    category: form.category,
    description: form.description.trim(),
    date: form.date,
    startTime: form.startTime,
    endTime: form.endTime,
    venue: form.venue.trim(),
    organizer: {
      name: form.organizerName.trim(),
    },
    capacity: Number(form.capacity),
    depositUsdc: Number(form.depositUsdc),
    status: 'open',
    banner:
      BANNER_POOL[
        Math.floor(Math.random() * BANNER_POOL.length)
      ],
  }
}

// Register attendee
export async function registerRequest({
  event,
  wallet,
  deposit,
}) {
  await wait(700)

  return {
    id: `att-${Date.now()}`,
    eventId: event.id,
    name: 'You (demo)',
    wallet: wallet.address,
    depositUsdc: event.depositUsdc,
    depositStatus: 'Deposited',
    checkedIn: false,
    refundStatus: 'Pending',
    txHash: deposit.txHash,
  }
}

// Check in attendee
export async function checkInRequest(attendee) {
  await wait(500)

  return {
    ...attendee,
    checkedIn: true,
  }
}

// Finalize event
export async function finalizeEventRequest(
  eventAttendees
) {
  await wait(1000)

  return eventAttendees.map((attendee) => ({
    ...attendee,
    refundStatus: attendee.checkedIn
      ? 'Refunded'
      : 'Forfeited',
  }))
}


export async function fetchOrganizerAccess(walletAddress) {
  if (!walletAddress) return false

  // Authenticate wallet ownership with FastAPI.
  await login(walletAddress, (message) =>
    signMessage(message, walletAddress)
  )

  // Backend checks organizer permission.
  const user = await getMe(walletAddress)

  console.log('Organizer permission:', user)

  return Boolean(user.isOrganizer)
}
