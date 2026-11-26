import { useMemo, useState } from 'react'
import { CalendarX, Search, SearchX } from 'lucide-react'
import { useDemo } from '../context/DemoContext'
import EventCard from '../components/EventCard'
import { DemoTag, EmptyState, inputClass } from '../components/ui'
import { EVENT_FILTERS, EVENT_STATUS_META } from '../constants'

const SEARCHABLE_FIELDS = (event) => [event.title, event.category, event.venue, event.organizer.name]

function EventCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
      <div className="aspect-[16/10] animate-pulse bg-slate-200" />
      <div className="space-y-3 p-5">
        <div className="h-3 w-1/4 animate-pulse rounded bg-slate-200" />
        <div className="h-5 w-3/4 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-slate-200" />
      </div>
    </div>
  )
}

function filterLabel(filter) {
  return filter === 'all' ? 'All' : EVENT_STATUS_META[filter].label
}

export default function ExplorePage() {
  const { events, attendees, isLoading, isWakingUp, loadError } = useDemo()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')

  const seatsByEvent = useMemo(
    () => attendees.reduce((counts, attendee) => ({ ...counts, [attendee.eventId]: (counts[attendee.eventId] ?? 0) + 1 }), {}),
    [attendees],
  )

  const visibleEvents = useMemo(() => {
  const normalizedQuery = query.trim().toLowerCase()

  const statusOrder = {
    open: 0,
    closed: 1,
    ended: 2,
    cancelled: 3,
  }

  return events
    .filter((event) => {
      const matchesFilter = filter === 'all' || event.status === filter

      const matchesQuery =
        !normalizedQuery ||
        SEARCHABLE_FIELDS(event).some((field) =>
          String(field ?? '').toLowerCase().includes(normalizedQuery)
        )

      return matchesFilter && matchesQuery
    })
    .sort((a, b) =>
      (statusOrder[a.status] ?? 99) - (statusOrder[b.status] ?? 99)
    )
}, [events, query, filter])

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-bold uppercase tracking-wider text-emerald-700">University events</p>
            <DemoTag />
          </div>
          <h1 className="text-3xl sm:text-4xl">Explore events</h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-600">
            Reserve a seat in campus workshops with a refundable mUSDC deposit. Attend, check in, and your deposit comes back.
          </p>
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by title, venue or organizer"
              aria-label="Search events"
              className={`${inputClass} pl-11`}
            />
          </div>

          <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-2">
            {EVENT_FILTERS.map((item) => {
              const count = events.filter((event) => item === 'all' || event.status === item).length
              const isActive = filter === item
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setFilter(item)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition duration-200 ${
                    isActive
                      ? 'bg-navy-900 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-navy-300 hover:text-navy-900'
                  }`}
                >
                  {filterLabel(item)}
                  <span className={`ml-2 ${isActive ? 'text-navy-200' : 'text-slate-400'}`}>{count}</span>
                </button>
              )
            })}
          </div>
        </div>

        {loadError && (
          <EmptyState icon={CalendarX} title="Events unavailable" description={loadError} />
        )}

       {!loadError && isLoading && (
  <div className="space-y-4">
    {isWakingUp && (
      <div
        role="status"
        className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
      >
        <p className="font-semibold">Waking up the server</p>
        <p className="mt-1">
          Our free hosting service is starting up.
          This may take around 30 seconds.
        </p>
      </div>
    )}

    <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((item) => (
        <EventCardSkeleton key={item} />
      ))}
    </div>
  </div>
)}

        {!loadError && !isLoading && visibleEvents.length === 0 && (
          <EmptyState
            icon={SearchX}
            title="No events match your search"
            description="Try a different keyword or switch the status filter to see more events."
          />
        )}

        {!loadError && !isLoading && visibleEvents.length > 0 && (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {visibleEvents.map((event) => (
              <EventCard key={event.id} event={event} seatsTaken={seatsByEvent[event.id] ?? 0} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
