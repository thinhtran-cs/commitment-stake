export const EVENT_STATUS_META = {
  open: { label: 'Open', tone: 'success' },
  closed: { label: 'Closed', tone: 'warning' },
  ended: { label: 'Ended', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
}

export const EVENT_FILTERS = ['all', 'open', 'closed', 'ended', 'cancelled']

export const EVENT_CATEGORIES = ['Workshop', 'Career', 'Hackathon', 'Seminar', 'Panel']

export const CHECK_IN_VALIDITY_OPTIONS = [
  { label: '30 sec', seconds: 30 },
  { label: '1 min', seconds: 60 },
  { label: '5 min', seconds: 300 },
  { label: '15 min', seconds: 900 },
]

export const REFUND_META = {
  Pending: { label: 'Returned when you check in', tone: 'warning' },
  Refunded: { label: 'Refunded', tone: 'success' },
  Forfeited: { label: 'Forfeited (no-show)', tone: 'danger' },
  Cancelled: { label: 'Event cancelled: refund available', tone: 'info' },
}
