// DEMO DATA ONLY: mock events, attendees and wallet for interface preview. Not real records.

export const DEMO_WALLET = '0x7a3F9c2E8b1D4f6A0e5C7b9D2f8A1c3E6b4F0d91'

const BANNER_WORKSHOP =
  'https://images.pexels.com/photos/14382529/pexels-photo-14382529.jpeg?auto=compress&cs=tinysrgb&h=650&w=940'
const BANNER_CONFERENCE =
  'https://images.pexels.com/photos/9275222/pexels-photo-9275222.jpeg?auto=compress&cs=tinysrgb&h=650&w=940'
const BANNER_TEAM =
  'https://images.pexels.com/photos/1181260/pexels-photo-1181260.jpeg?auto=compress&cs=tinysrgb&h=650&w=940'
const BANNER_CLASSROOM =
  'https://images.pexels.com/photos/19895774/pexels-photo-19895774.jpeg?auto=compress&cs=tinysrgb&h=650&w=940'
const BANNER_SEMINAR =
  'https://images.pexels.com/photos/29253461/pexels-photo-29253461.jpeg?auto=compress&cs=tinysrgb&h=650&w=940'
const BANNER_CODING =
  'https://images.pexels.com/photos/4078342/pexels-photo-4078342.jpeg?auto=compress&cs=tinysrgb&h=650&w=940'

export const BANNER_POOL = [
  BANNER_WORKSHOP,
  BANNER_CONFERENCE,
  BANNER_TEAM,
  BANNER_CLASSROOM,
  BANNER_SEMINAR,
  BANNER_CODING,
]

const FIRST_NAMES = ['Ava', 'Noah', 'Mia', 'Liam', 'Zara', 'Ethan', 'Priya', 'Lucas', 'Sofia', 'Omar', 'Hana', 'Kai', 'Elena', 'Mateo', 'Amara', 'Ravi', 'Ingrid', 'Leo', 'Nadia', 'Jonah']
const LAST_NAMES = ['Chen', 'Patel', 'Okafor', 'Rossi', 'Kim', 'Novak', 'Haddad', 'Silva', 'Nguyen', 'Brooks', 'Larsen', 'Tanaka', 'Mensah', 'Ortiz', 'Ivanova']

function demoAddress(seed) {
  const block = ((seed * 2654435761) % 2 ** 32).toString(16).padStart(8, '0')
  return `0x${block.repeat(5)}`
}

export function demoHash(seed) {
  const block = ((seed * 2654435761) % 2 ** 32).toString(16).padStart(8, '0')
  return `0x${block.repeat(8)}`
}

export function randomDemoHash() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

function createSeedAttendees({ eventId, count, checkedIn, ended, depositUsdc, offset }) {
  return Array.from({ length: count }, (_, index) => {
    const attended = index < checkedIn
    return {
      id: `${eventId}-seed-${index + 1}`,
      eventId,
      name: `${FIRST_NAMES[index % FIRST_NAMES.length]} ${LAST_NAMES[(index * 7) % LAST_NAMES.length]}`,
      wallet: demoAddress(offset + index),
      depositUsdc,
      depositStatus: 'Deposited',
      checkedIn: attended,
      refundStatus: ended ? (attended ? 'Refunded' : 'Forfeited') : 'Pending',
      txHash: demoHash(offset + index),
    }
  })
}

function createDemoUserTicket({ eventId, depositUsdc, checkedIn, refundStatus, seed }) {
  return {
    id: `${eventId}-demo-you`,
    eventId,
    name: 'You (demo)',
    wallet: DEMO_WALLET,
    depositUsdc,
    depositStatus: 'Deposited',
    checkedIn,
    refundStatus,
    txHash: demoHash(seed),
  }
}

export const DEMO_EVENTS = [
  {
    id: 'evt-smart-contracts',
    title: 'Intro to Smart Contracts Workshop',
    category: 'Workshop',
    description:
      'A hands-on introduction to writing and deploying a simple escrow contract on a test network. Bring a laptop; no prior blockchain experience is needed.',
    date: '2026-11-20',
    startTime: '14:00',
    endTime: '16:00',
    venue: 'Engineering Hall, Room 204',
    organizer: { name: 'Blockchain Society' },
    capacity: 40,
    depositUsdc: 10,
    status: 'open',
    banner: BANNER_WORKSHOP,
  },
  {
    id: 'evt-web3-careers',
    title: 'Web3 Careers Panel',
    category: 'Career',
    description:
      'Alumni working in blockchain engineering, finance and policy share how they landed their first role, followed by a moderated Q&A.',
    date: '2026-11-18',
    startTime: '14:30',
    endTime: '16:30',
    venue: 'Main Auditorium',
    organizer: { name: 'Careers Office' },
    capacity: 60,
    depositUsdc: 5,
    status: 'closed',
    banner: BANNER_CONFERENCE,
  },
  {
    id: 'evt-avalanche-hackathon',
    title: 'Hackathon Kickoff: Build on Avalanche',
    category: 'Hackathon',
    description:
      'Form teams, pick a problem and get mentor access for the weekend build. Teams receive a starter kit and test network funds.',
    date: '2026-11-28',
    startTime: '09:00',
    endTime: '12:00',
    venue: 'Student Union Ballroom',
    organizer: { name: 'Developer Club' },
    capacity: 100,
    depositUsdc: 15,
    status: 'open',
    banner: BANNER_TEAM,
  },
  {
    id: 'evt-data-ethics',
    title: 'Data Ethics Roundtable',
    category: 'Panel',
    description:
      'A roundtable on consent, privacy and fairness in on-chain data, with student reflections and open discussion.',
    date: '2026-10-30',
    startTime: '10:00',
    endTime: '12:00',
    venue: 'Law Building, Room 110',
    organizer: { name: 'Technology & Society Forum' },
    capacity: 30,
    depositUsdc: 10,
    status: 'ended',
    banner: BANNER_CLASSROOM,
  },
  {
    id: 'evt-stablecoins-seminar',
    title: 'Stablecoins Explained: Payments Seminar',
    category: 'Seminar',
    description:
      'How stablecoins move money, where the risks sit, and what regulation looks like for campus-friendly payments.',
    date: '2026-11-05',
    startTime: '13:00',
    endTime: '14:30',
    venue: 'Business School Atrium',
    organizer: { name: 'Finance Club' },
    capacity: 50,
    depositUsdc: 10,
    status: 'ended',
    banner: BANNER_SEMINAR,
  },
]

const EVENT_BY_ID = Object.fromEntries(DEMO_EVENTS.map((event) => [event.id, event]))

export const DEMO_ATTENDEES = [
  ...createSeedAttendees({ eventId: 'evt-smart-contracts', count: 28, checkedIn: 0, ended: false, depositUsdc: 10, offset: 1 }),
  createDemoUserTicket({ eventId: 'evt-smart-contracts', depositUsdc: 10, checkedIn: false, refundStatus: 'Pending', seed: 901 }),
  ...createSeedAttendees({ eventId: 'evt-web3-careers', count: 60, checkedIn: 0, ended: false, depositUsdc: 5, offset: 100 }),
  ...createSeedAttendees({ eventId: 'evt-avalanche-hackathon', count: 64, checkedIn: 0, ended: false, depositUsdc: 15, offset: 200 }),
  ...createSeedAttendees({ eventId: 'evt-data-ethics', count: 26, checkedIn: 22, ended: true, depositUsdc: 10, offset: 300 }),
  createDemoUserTicket({ eventId: 'evt-data-ethics', depositUsdc: 10, checkedIn: true, refundStatus: 'Refunded', seed: 902 }),
  ...createSeedAttendees({ eventId: 'evt-stablecoins-seminar', count: 41, checkedIn: 35, ended: true, depositUsdc: 10, offset: 400 }),
]
