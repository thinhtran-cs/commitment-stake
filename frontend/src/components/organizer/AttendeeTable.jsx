import { useState } from 'react'
import { Check, Search, Users } from 'lucide-react'
import { Badge, Button, Card, EmptyState } from '../ui'
import { REFUND_META } from '../../constants'
import { formatUsdc, shortAddress } from '../../utils/format'

export default function AttendeeTable({ attendees, isEnded, onCheckIn }) {
  const [pendingId, setPendingId] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredAttendees = attendees.filter((attendee) => {
      const wallet = String(attendee.wallet ?? '').toLowerCase()
      const name = String(attendee.name ?? '').toLowerCase()
      const ticketCode = wallet.slice(-4)

      return (
      wallet.includes(normalizedQuery) ||
      name.includes(normalizedQuery) ||
      ticketCode.includes(normalizedQuery)
      )
})

  async function handleCheckIn(attendeeId) {
    setPendingId(attendeeId)
    try {
      await onCheckIn(attendeeId)
    } finally {
      setPendingId(null)
    }
  }

  if (attendees.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No attendees yet"
        description="Registrations will appear here as students deposit and register for this event."
      />
    )
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
        <h2 className="text-lg">Attendees</h2>
        <span className="text-sm font-semibold text-slate-600">{attendees.length} registered</span>
      </div>

      <div className="border-b border-slate-100 px-6 py-4">
  <div className="relative max-w-md">
    <Search
      size={18}
      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
    />

    <input
      type="search"
      value={searchQuery}
      onChange={(event) => setSearchQuery(event.target.value)}
      placeholder="Search by wallet or ticket code..."
      aria-label="Search attendees"
      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
    />
  </div>

  <p className="mt-2 text-xs text-slate-500">
    Showing {filteredAttendees.length} of {attendees.length} attendees
  </p>
</div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-6 py-3">Attendee</th>
              <th className="px-6 py-3">Deposit</th>
              <th className="px-6 py-3">Status</th>
              <th className="px-6 py-3">Refund</th>
              <th className="px-6 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
              {filteredAttendees.length === 0 && (
                <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-sm text-slate-500">
                    No attendees match your search.
                </td>
                </tr>
              )}
            {filteredAttendees.map((attendee) => {
              const refund = REFUND_META[attendee.refundStatus]
              return (
                <tr key={attendee.id} className="transition hover:bg-slate-50/70">
                  <td className="px-6 py-4">
                    <p className="font-semibold text-navy-900">{attendee.name}</p>
                    <p className="font-mono text-xs text-slate-500">{shortAddress(attendee.wallet)}</p>
                    <p className="mt-1 font-mono text-xs font-semibold text-emerald-700">
                        Ticket code: {attendee.wallet.slice(-4).toUpperCase()}
                    </p>
                  </td>
                  <td className="px-6 py-4 font-semibold text-navy-900">{formatUsdc(attendee.depositUsdc)}</td>
                  <td className="px-6 py-4">
                    {attendee.checkedIn ? (
                      <Badge tone="success">Checked in</Badge>
                    ) : (
                      <Badge tone="neutral">Not checked in</Badge>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <Badge tone={refund.tone}>{refund.label}</Badge>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {attendee.checkedIn ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
                        <Check size={16} />
                        Done
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        className="px-3.5 py-2"
                        onClick={() => handleCheckIn(attendee.id)}
                        disabled={isEnded || pendingId !== null || attendee.ticketStatus !== 'REGISTERED'}
                      >
                        {pendingId === attendee.id ? 'Signing...' : 'Issue QR'}
                      </Button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {filteredAttendees.length === 0 && (
        <p className="px-6 py-8 text-center text-sm text-slate-500">
            No attendees match your search.
            </p>
        )}
      </div>
    </Card>
  )
}
