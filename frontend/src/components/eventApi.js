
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
  await wait(400)
  return structuredClone(DEMO_EVENTS)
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

// Demo organizer permission check.
//
// Only the predefined demo wallet is approved.
// This is NOT real authorization.
// FastAPI must validate signed wallet ownership
// and check a server-side organizer allowlist.

export async function fetchOrganizerAccess(
  walletAddress
) {
  await wait(250)

  return (
    typeof walletAddress === 'string' &&
    walletAddress.toLowerCase() ===
      DEMO_WALLET.toLowerCase()
  )
}
