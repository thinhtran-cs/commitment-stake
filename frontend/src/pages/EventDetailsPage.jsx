import { ArrowLeft, CalendarDays, Clock, MapPin, UserRound, Users, Coins } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useDemo } from '../context/DemoContext'
import RegisterPanel from '../components/event/RegisterPanel'
import RulesCard from '../components/event/RulesCard'
import { Badge, Card, DemoTag, EmptyState } from '../components/ui'
import { EVENT_STATUS_META } from '../constants'
import { formatEventDate, formatTimeRange, formatUsdc } from '../utils/format'

function InfoItem({ icon: Icon, label, value }) {
  return (
    <div className="flex gap-3">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
        <Icon size={18} />
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-0.5 font-semibold text-navy-900">{value}</p>
      </div>
    </div>
  )
}

function EventDetailsSkeleton({ isWakingUp }) {
  return (
    <div className="space-y-6">
      {isWakingUp && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          Waking up the server (free hosting).
          This may take about 30 seconds.
        </div>
      )}

      <div className="h-72 animate-pulse rounded-3xl bg-slate-200" />
      <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
    </div>
  )
}

export default function EventDetailsPage() {
  const { eventId } = useParams()
  const {
  events,
  attendees,
  wallet,
  isLoading,
  isWakingUp,
  isConnecting,
  walletError,
  connectWallet,
  registerForEvent,
} = useDemo()

  if (isLoading) {
  return <EventDetailsSkeleton isWakingUp={isWakingUp} />
}

  const event = events.find((item) => item.id === eventId)
  if (!event) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="Event not found"
        description="This event may have been removed or the link is incorrect."
        action={
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800">
            <ArrowLeft size={16} />
            Back to events
          </Link>
        }
      />
    )
  }

  const eventAttendees = attendees.filter((attendee) => attendee.eventId === event.id)
  const seatsLeft = Math.max(event.capacity - eventAttendees.length, 0)
  const myAttendee = wallet ? eventAttendees.find((attendee) => attendee.wallet === wallet.address) : null
  const status = EVENT_STATUS_META[event.status]

  return (
    <div className="space-y-8">
      <Link
        to="/"
        className="inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-navy-700 transition hover:text-emerald-700"
      >
        <ArrowLeft size={16} />
        All events
      </Link>

      <section className="relative isolate overflow-hidden rounded-3xl bg-navy-900 shadow-lg">
        <img src={event.banner} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-70" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-navy-950 via-navy-950/60 to-navy-950/10" />
        <div className="flex min-h-72 flex-col justify-end gap-4 p-6 sm:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={status.tone}>{status.label}</Badge>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white ring-1 ring-inset ring-white/25">
              {event.category}
            </span>
            <DemoTag />
          </div>
          <h1 className="max-w-3xl text-3xl text-white sm:text-4xl">{event.title}</h1>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="p-6 sm:p-8">
            <h2 className="text-xl">About this event</h2>
            <p className="mt-3 leading-relaxed text-slate-600">
                {event.description?.trim() || 'No description available for this event.'}
            </p>

            <div className="mt-8 grid gap-6 border-t border-slate-100 pt-8 sm:grid-cols-2">
              <InfoItem icon={CalendarDays} label="Date" value={formatEventDate(event.date)} />
              <InfoItem icon={Clock} label="Time" value={formatTimeRange(event.startTime, event.endTime)} />
              <InfoItem icon={MapPin} label="Venue" value={event.venue} />
              <InfoItem icon={UserRound} label="Organizer" value={event.organizer.name} />
              <InfoItem icon={Users} label="Capacity" value={`${event.capacity} seats`} />
              <InfoItem icon={Coins} label="Deposit" value={formatUsdc(event.depositUsdc)} />
            </div>
          </Card>

          <RulesCard depositUsdc={event.depositUsdc} />
        </div>

        <aside className="order-first lg:order-none lg:sticky lg:top-24 lg:self-start">
          <RegisterPanel
            event={event}
            seatsLeft={seatsLeft}
            myAttendee={myAttendee}
            wallet={wallet}
            isConnecting={isConnecting}
            walletError={walletError}
            onConnect={connectWallet}
            onRegister={registerForEvent}
          />
        </aside>
      </div>
    </div>
  )
}
