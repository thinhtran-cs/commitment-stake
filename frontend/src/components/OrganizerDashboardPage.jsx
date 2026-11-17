import { useState } from 'react'
import { CalendarPlus, LayoutDashboard, QrCode } from 'lucide-react'
import { useDemo } from '../context/DemoContext'
import AnalyticsPanel from '../components/organizer/AnalyticsPanel'
import AttendeeTable from '../components/organizer/AttendeeTable'
import CheckInQrPanel from '../components/organizer/CheckInQrPanel'
import CreateEventForm from '../components/organizer/CreateEventForm'
import FinalizeCard from '../components/organizer/FinalizeCard'
import { Card, DemoTag, EmptyState, inputClass } from '../components/ui'
import { EVENT_STATUS_META } from '../constants'
import { formatEventDate } from '../utils/format'

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'checkin', label: 'Check-in', icon: QrCode },
  { id: 'create', label: 'Create event', icon: CalendarPlus },
]

function DashboardSkeleton() {
  return <div className="h-96 animate-pulse rounded-2xl bg-slate-200" />
}

export default function OrganizerDashboardPage() {
  const { events, attendees, isLoading, loadError, createEvent, checkInAttendee, finalizeEvent } = useDemo()
  const [tab, setTab] = useState('overview')
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState(null)

  if (isLoading) return <DashboardSkeleton />

  if (loadError || events.length === 0) {
    return (
      <EmptyState
        icon={LayoutDashboard}
        title={loadError ? 'Dashboard unavailable' : 'No events yet'}
        description={loadError ?? 'Create your first event to start registering attendees.'}
        action={
          !loadError && (
            <button
              type="button"
              onClick={() => setTab('create')}
              className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Create an event
            </button>
          )
        }
      />
    )
  }

  const selected = events.find((event) => event.id === selectedId) ?? events[0]
  const eventAttendees = attendees.filter((attendee) => attendee.eventId === selected.id)
  const isEnded = selected.status === 'ended'

  async function handleCheckIn(attendeeId) {
    setNotice(null)
    try {
      await checkInAttendee(attendeeId)
    } catch {
      setNotice({ tone: 'error', text: 'Check-in could not be saved. Please try again.' })
    }
  }

  async function handleFinalize() {
    setNotice(null)
    try {
      await finalizeEvent(selected.id)
      setNotice({ tone: 'success', text: 'Event finalized. Refunds and forfeits are now recorded (demo).' })
    } catch {
      setNotice({ tone: 'error', text: 'Finalization failed. Please try again.' })
    }
  }

  async function handleCreate(form) {
    setNotice(null)
    const event = await createEvent(form)
    setSelectedId(event.id)
    setTab('overview')
    setNotice({ tone: 'success', text: `"${event.title}" is now open for registration (demo).` })
  }

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-bold uppercase tracking-wider text-emerald-700">Organizer</p>
            <DemoTag />
          </div>
          <h1 className="text-3xl sm:text-4xl">Organizer dashboard</h1>
          <p className="text-base text-slate-600">Manage registrations, check-in and finalization for your events.</p>
        </div>

        {tab !== 'create' && (
          <label className="w-full space-y-2 lg:w-80">
            <span className="block text-sm font-semibold text-navy-900">Event</span>
            <select
              value={selected.id}
              onChange={(event) => setSelectedId(event.target.value)}
              className={`${inputClass} cursor-pointer`}
            >
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title} ({EVENT_STATUS_META[event.status].label})
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-sm">
        <span className="font-semibold text-navy-900">{selected.title}</span>
        <span className="text-slate-600">{formatEventDate(selected.date)}</span>
        <span className="text-slate-600">{selected.venue}</span>
      </Card>

      <div role="tablist" aria-label="Dashboard sections" className="flex gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200">
        {TABS.map((item) => {
          const isActive = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(item.id)}
              className={`inline-flex flex-1 shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200 ${
                isActive ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900'
              }`}
            >
              <item.icon size={16} />
              {item.label}
            </button>
          )
        })}
      </div>

      {notice && (
        <p
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-medium ${
            notice.tone === 'success' ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-800'
          }`}
        >
          {notice.text}
        </p>
      )}

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <AnalyticsPanel event={selected} attendees={eventAttendees} />
          <FinalizeCard event={selected} attendeeCount={eventAttendees.length} onFinalize={handleFinalize} />
        </div>
      )}

      {tab === 'checkin' && (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <CheckInQrPanel key={selected.id} event={selected} />
          <AttendeeTable attendees={eventAttendees} isEnded={isEnded} onCheckIn={handleCheckIn} />
        </div>
      )}

      {tab === 'create' && (
        <div className="max-w-3xl">
          <CreateEventForm onCreate={handleCreate} />
        </div>
      )}
    </div>
  )
}
