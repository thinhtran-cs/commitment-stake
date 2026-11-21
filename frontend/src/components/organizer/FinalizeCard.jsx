import { useState } from 'react'
import { Flag, Lock } from 'lucide-react'
import { Badge, Button, Card, Modal } from '../ui'
import { formatUsdc } from '../../utils/format'

export default function FinalizeCard({ event, attendeeCount, onFinalize }) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isFinalizing, setIsFinalizing] = useState(false)
  const isEnded = event.status === 'ended'

  async function handleConfirm() {
    setIsFinalizing(true)
    try {
      await onFinalize()
    } finally {
      setIsFinalizing(false)
      setConfirmOpen(false)
    }
  }

  return (
    <Card className="h-fit space-y-5 p-6">
      <div className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-xl bg-navy-900 text-emerald-400">
          {isEnded ? <Lock size={18} /> : <Flag size={18} />}
        </div>
        <div>
          <h2 className="text-lg">Finalize event</h2>
          {isEnded ? <Badge tone="neutral">Finalized</Badge> : <Badge tone="warning">Not finalized</Badge>}
        </div>
      </div>

      <p className="text-sm leading-relaxed text-slate-600">
        Finalizing releases refunds to checked-in attendees and forfeits deposits for no-shows. Each deposit is {formatUsdc(event.depositUsdc)}.
      </p>

      <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
        {attendeeCount} registered attendees will be settled.
      </p>

      <Button className="w-full" variant="secondary" disabled={isEnded || attendeeCount === 0} onClick={() => setConfirmOpen(true)}>
        {isEnded ? 'Event already finalized' : 'Finalize event'}
      </Button>

      <Modal open={confirmOpen} title="Finalize this event?" onClose={() => !isFinalizing && setConfirmOpen(false)}>
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-slate-600">
            This settles every deposit for <span className="font-semibold text-navy-900">{event.title}</span>. Checked-in
            attendees are refunded and no-shows are forfeited. The event cannot be reopened.
          </p>
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Demo only: no funds are moved.</p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={isFinalizing}>
              Cancel
            </Button>
            <Button onClick={handleConfirm} disabled={isFinalizing}>
              {isFinalizing ? 'Finalizing...' : 'Yes, finalize'}
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  )
}
