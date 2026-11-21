import { useState } from 'react'
import { Check, Users } from 'lucide-react'
import { Badge, Button, Card, EmptyState } from '../ui'
import { REFUND_META } from '../../constants'
import { formatUsdc, shortAddress } from '../../utils/format'

export default function AttendeeTable({ attendees, isEnded, onCheckIn }) {
  const [pendingId, setPendingId] = useState(null)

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
            {attendees.map((attendee) => {
              const refund = REFUND_META[attendee.refundStatus]
              return (
                <tr key={attendee.id} className="transition hover:bg-slate-50/70">
                  <td className="px-6 py-4">
                    <p className="font-semibold text-navy-900">{attendee.name}</p>
                    <p className="font-mono text-xs text-slate-500">{shortAddress(attendee.wallet)}</p>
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
      </div>
    </Card>
  )
}
