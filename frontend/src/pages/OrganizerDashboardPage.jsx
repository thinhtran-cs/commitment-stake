import { useState } from 'react'
import { CalendarPlus, KeyRound, LayoutDashboard, QrCode } from 'lucide-react'
import { useDemo } from '../context/DemoContext'
import AnalyticsPanel from '../components/organizer/AnalyticsPanel'
import AttendeeTable from '../components/organizer/AttendeeTable'
import CheckInQrPanel from '../components/organizer/CheckInQrPanel'
import CreateEventForm from '../components/organizer/CreateEventForm'
import FinalizeCard from '../components/organizer/FinalizeCard'
import { Badge, Button, Card, DemoTag, EmptyState, TxLink, inputClass } from '../components/ui'
import { friendlyError } from '../services/contracts'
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
  const {
    events: allEvents,
    attendees,
    wallet,
    isLoading,
    loadError,
    isSignedIn,
    signIn,
    createEvent,
    issueProof,
    finalizeEvent,
    cancelEvent,
  } = useDemo()
  const [tab, setTab] = useState('overview')
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState(null)
  const [proof, setProof] = useState(null)
  const [isSigningIn, setIsSigningIn] = useState(false)

  if (isLoading) return <DashboardSkeleton />

  // Mỗi organizer chỉ quản lý sự kiện do ví mình tạo.
  const events = allEvents.filter((event) => event.organizerAddress.toLowerCase() === wallet?.address.toLowerCase())

  if (loadError || (events.length === 0 && tab !== 'create')) {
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

  const selected = events.find((event) => event.id === selectedId) ?? events[0] ?? null
  const eventAttendees = selected ? attendees.filter((attendee) => attendee.eventId === selected.id) : []
  const nowSec = Date.now() / 1000
  const canIssue =
    selected?.onchainStatus === 'OPEN' && nowSec >= selected.checkInStartUnix && nowSec <= selected.checkInEndUnix

  // Nhân viên đã thấy người thật ở cổng: backend ký bằng chứng EIP-712 cho đúng ví đó.
  async function handleCheckIn(attendeeId) {
    setNotice(null)
    const attendee = eventAttendees.find((item) => item.id === attendeeId)
    try {
      setProof(await issueProof(selected.eventId, attendee.wallet))
    } catch (error) {
      console.error('Issue proof error:', error)
      setNotice({ tone: 'error', text: friendlyError(error) })
    }
  }

  async function handleFinalize() {
    setNotice(null)
    try {
      const hash = await finalizeEvent(selected.eventId)
      setNotice({ tone: 'success', text: 'Event finalized on-chain. No-show deposits were settled.', hash })
    } catch (error) {
      console.error('Finalize error:', error)
      setNotice({ tone: 'error', text: friendlyError(error) })
    }
  }

  async function handleCancel() {
    setNotice(null)
    try {
      const hash = await cancelEvent(selected.eventId)
      setNotice({
        tone: 'success',
        text: 'Event cancelled on-chain. Attendees who did not check in can now withdraw their full deposit.',
        hash,
      })
    } catch (error) {
      console.error('Cancel event error:', error)
      setNotice({ tone: 'error', text: friendlyError(error) })
    }
  }

  async function handleSignIn() {
    setNotice(null)
    setIsSigningIn(true)
    try {
      await signIn()
    } catch (error) {
      console.error('Sign in error:', error)
      setNotice({ tone: 'error', text: friendlyError(error) })
    } finally {
      setIsSigningIn(false)
    }
  }

  async function handleCreate(form) {
    setNotice(null)
    const event = await createEvent(form)
    setSelectedId(event.id)
    setTab('overview')
    setNotice({
      tone: event.metadataError ? 'error' : 'success',
      text: event.metadataError
        ? `Event #${event.id} was created on-chain, but its title/description could not be saved: ${event.metadataError}`
        : `"${event.title}" (event #${event.id}) is now open for registration.`,
      hash: event.hash,
    })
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
          {isSignedIn ? (
            <Badge tone="success">
              <KeyRound size={13} className="mr-1.5" />
              Signed in: QR codes and event details save without extra prompts
            </Badge>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" className="px-3.5 py-2" onClick={handleSignIn} disabled={isSigningIn}>
                <KeyRound size={16} />
                {isSigningIn ? 'Waiting for wallet...' : 'Sign in to issue QR codes'}
              </Button>
              <span className="text-xs text-slate-500">One free signature, no transaction. Do it before check-in starts.</span>
            </div>
          )}
        </div>

        {tab !== 'create' && selected && (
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

      {selected && (
        <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-sm">
          <span className="font-semibold text-navy-900">{selected.title}</span>
          <span className="text-slate-600">{formatEventDate(selected.date)}</span>
          <span className="text-slate-600">{selected.venue}</span>
          <span className="text-slate-600">
            Check-in {selected.checkInStart.slice(11, 16)}–{selected.checkInEnd.slice(11, 16)}
          </span>
        </Card>
      )}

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
          {notice.hash && (
            <span className="mt-1 block">
              <TxLink hash={notice.hash} />
            </span>
          )}
        </p>
      )}

      {tab === 'overview' && selected && (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <AnalyticsPanel event={selected} attendees={eventAttendees} />
          <FinalizeCard
            key={selected.id}
            event={selected}
            attendeeCount={eventAttendees.length}
            onFinalize={handleFinalize}
            onCancel={handleCancel}
          />
        </div>
      )}

      {tab === 'checkin' && selected && (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <CheckInQrPanel key={selected.id} event={selected} proof={proof?.eventId === selected.eventId ? proof : null} canIssue={canIssue} />
          <AttendeeTable attendees={eventAttendees} isEnded={!canIssue} onCheckIn={handleCheckIn} />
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
