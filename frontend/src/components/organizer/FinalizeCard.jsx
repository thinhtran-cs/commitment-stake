import { useState } from 'react'
import { Ban, Flag, Lock } from 'lucide-react'
import { Badge, Button, Card, Modal } from '../ui'
import { formatUsdc } from '../../utils/format'

export default function FinalizeCard({ event, attendeeCount, onFinalize, onCancel }) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isFinalizing, setIsFinalizing] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)
  const isEnded = event.onchainStatus !== 'OPEN'
  const checkInClosed = Date.now() / 1000 > event.checkInEndUnix

  async function handleConfirm() {
    setIsFinalizing(true)
    try {
      await onFinalize()
    } finally {
      setIsFinalizing(false)
      setConfirmOpen(false)
    }
  }

  async function handleCancel() {
    setIsCancelling(true)
    try {
      await onCancel()
    } finally {
      setIsCancelling(false)
      setCancelOpen(false)
    }
  }

  const statusBadge =
    event.onchainStatus === 'CANCELLED' ? (
      <Badge tone="danger">Cancelled</Badge>
    ) : isEnded ? (
      <Badge tone="neutral">Finalized</Badge>
    ) : (
      <Badge tone="warning">Not finalized</Badge>
    )

  return (
    <Card className="h-fit space-y-5 p-6">
      <div className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-xl bg-navy-900 text-emerald-400">
          {isEnded ? <Lock size={18} /> : <Flag size={18} />}
        </div>
        <div>
          <h2 className="text-lg">Finalize event</h2>
          {statusBadge}
        </div>
      </div>

      <p className="text-sm leading-relaxed text-slate-600">
        Checked-in attendees already got their {formatUsdc(event.depositUsdc)} back. Finalizing settles the no-show deposits:{' '}
        {event.noShowRule === 'ATTENDEE_SPLIT' ? 'checked-in attendees can then claim an equal share.' : 'they go to the event fund wallet.'}
        {' '}
        Anyone can finalize after check-in closes.
      </p>

      <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
        {attendeeCount} registered · {event.checkedInCount} checked in · {attendeeCount - event.checkedInCount} no-show.
      </p>

      <Button className="w-full" variant="secondary" disabled={isEnded || !checkInClosed} onClick={() => setConfirmOpen(true)}>
        {isEnded ? `Event ${event.onchainStatus.toLowerCase()}` : checkInClosed ? 'Finalize event' : 'Available after check-in closes'}
      </Button>

      <Modal open={confirmOpen} title="Finalize this event?" onClose={() => !isFinalizing && setConfirmOpen(false)}>
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-slate-600">
            This settles the no-show deposits of <span className="font-semibold text-navy-900">{event.title}</span> on-chain.
            It can only happen once and cannot be undone.
          </p>
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Core will ask you to confirm one transaction.</p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={isFinalizing}>
              Not now
            </Button>
            <Button onClick={handleConfirm} disabled={isFinalizing}>
              {isFinalizing ? 'Finalizing...' : 'Yes, finalize'}
            </Button>
          </div>
        </div>
      </Modal>

      {!isEnded && onCancel && (
        <div className="border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setCancelOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 hover:text-rose-800"
          >
            <Ban size={15} />
            Cancel this event
          </button>
          <p className="mt-1 text-xs text-slate-500">Everyone who has not checked in gets the full deposit back.</p>
        </div>
      )}

      <Modal open={cancelOpen} title="Cancel this event?" onClose={() => !isCancelling && setCancelOpen(false)}>
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-slate-600">
            <span className="font-semibold text-navy-900">{event.title}</span> will be cancelled on-chain. Nobody is
            penalised: every attendee who has not checked in can withdraw the full {formatUsdc(event.depositUsdc)} from
            My Ticket. Checked-in attendees were already refunded. This cannot be undone.
          </p>
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Core will ask you to confirm one transaction.</p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setCancelOpen(false)} disabled={isCancelling}>
              Keep event
            </Button>
            <Button variant="danger" onClick={handleCancel} disabled={isCancelling}>
              {isCancelling ? 'Cancelling...' : 'Yes, cancel event'}
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  )
}
