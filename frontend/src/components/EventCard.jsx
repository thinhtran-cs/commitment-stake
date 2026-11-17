import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, Coins, MapPin, Users } from 'lucide-react'
import { Badge } from './ui'
import { EVENT_STATUS_META } from '../constants'
import { formatEventDate, formatTime, formatUsdc } from '../utils/format'

export default function EventCard({ event, seatsTaken }) {
  const status = EVENT_STATUS_META[event.status]
  const seatsLeft = Math.max(event.capacity - seatsTaken, 0)

  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-navy-900/10 focus-visible:ring-4 focus-visible:ring-emerald-500/30 focus-visible:outline-none"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-navy-100">
        <img
          src={event.banner}
          alt={event.title}
          loading="lazy"
          className="size-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-linear-to-t from-navy-950/50 to-transparent" />
        <div className="absolute left-4 top-4">
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">{event.category}</p>
          <h3 className="mt-1.5 text-lg leading-snug">{event.title}</h3>
        </div>

        <ul className="space-y-2 text-sm text-slate-600">
          <li className="flex items-center gap-2.5">
            <CalendarDays size={16} className="shrink-0 text-navy-400" />
            {formatEventDate(event.date)} · {formatTime(event.startTime)}
          </li>
          <li className="flex items-center gap-2.5">
            <MapPin size={16} className="shrink-0 text-navy-400" />
            <span className="truncate">{event.venue}</span>
          </li>
          <li className="flex items-center gap-2.5">
            <Users size={16} className="shrink-0 text-navy-400" />
            {seatsLeft > 0 ? `${seatsLeft} of ${event.capacity} spots left` : 'Fully booked'}
          </li>
        </ul>

        <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-4">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-navy-900">
            <Coins size={16} className="text-emerald-600" />
            {formatUsdc(event.depositUsdc)} deposit
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 transition group-hover:gap-2">
            View
            <ArrowUpRight size={16} />
          </span>
        </div>
      </div>
    </Link>
  )
}
