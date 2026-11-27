import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Coins, QrCode, RotateCcw } from 'lucide-react'
import { formatUnits } from 'viem'
import { Badge, Button, Card, TxLink } from '../ui'
import { useDemo } from '../../context/DemoContext'
import { friendlyError, getEventOnChain } from '../../services/contracts'
import { EVENT_STATUS_META, REFUND_META } from '../../constants'
import { formatEventDate, formatTimeRange, formatUsdc } from '../../utils/format'

function StatusRow({ label, tone, value, detail }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 py-3 last:border-b-0">
      <span className="text-sm font-semibold text-slate-600">{label}</span>
      <div className="text-right">
        <Badge tone={tone}>{value}</Badge>
        {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
      </div>
    </div>
  )
}

export default function TicketCard({ ticket, event }) {
  const navigate = useNavigate()
  const { wallet, txByTicket, fetchProof, claimShare, refundCancelled } = useDemo()
  const [share, setShare] = useState(null)
  const [action, setAction] = useState({ busy: false, error: null, info: null })

  const eventStatus = EVENT_STATUS_META[event.status]
  const refund = REFUND_META[ticket.refundStatus]
  const ticketCode = wallet?.address?.slice(-4).toUpperCase() ?? '----'
  const txs = txByTicket[`${event.id}:${wallet.address.toLowerCase()}`] ?? {}
  const nowSec = Date.now() / 1000
  const inCheckInWindow =
    event.onchainStatus === 'OPEN' && nowSec >= event.checkInStartUnix && nowSec <= event.checkInEndUnix
  const canCheckIn = ticket.ticketStatus === 'REGISTERED' && inCheckInWindow
  const canClaim =
    event.onchainStatus === 'FINALIZED' && event.noShowRule === 'ATTENDEE_SPLIT' && ticket.checkedIn && !ticket.claimed
  // Sự kiện bị hủy: vé chưa check-in tự lấy lại đủ cọc (refundCancelled).
  const canRefund = event.onchainStatus === 'CANCELLED' && ticket.ticketStatus === 'REGISTERED'

  useEffect(() => {
    if (!canClaim) return
    getEventOnChain(event.eventId)
      .then((onchain) => setShare(onchain.sharePerAttendee))
      .catch((error) => console.error('getEvent error:', error))
  }, [canClaim, event.eventId])

  // Nút dự phòng: không quét được QR thì lấy bằng chứng còn hạn organizer vừa cấp cho ví này.
  async function handleGetProof() {
    setAction({ busy: true, error: null, info: null })
    try {
      const proof = await fetchProof(event.eventId)
      if (!proof) {
        setAction({ busy: false, error: null, info: 'No check-in proof yet. Ask the organizer to verify you at the door.' })
        return
      }
      navigate(new URL(proof.checkInUrl).pathname + new URL(proof.checkInUrl).search)
    } catch (error) {
      setAction({ busy: false, error: friendlyError(error), info: null })
    }
  }

  async function handleClaim() {
    setAction({ busy: true, error: null, info: null })
    try {
      await claimShare(event.eventId)
      setAction({ busy: false, error: null, info: 'Share claimed.' })
    } catch (error) {
      setAction({ busy: false, error: friendlyError(error), info: null })
    }
  }

  async function handleRefund() {
    setAction({ busy: true, error: null, info: null })
    try {
      await refundCancelled(event.eventId)
      setAction({ busy: false, error: null, info: 'Your full deposit is back in your wallet.' })
    } catch (error) {
      setAction({ busy: false, error: friendlyError(error), info: null })
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="grid md:grid-cols-[1fr_280px]">
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap gap-2">
            <Badge tone="info">Ticket</Badge>
            <Badge tone={eventStatus.tone}>{eventStatus.label}</Badge>
          </div>
          <h2 className="mt-4 text-xl">{event.title}</h2>
          <div className="mt-4 inline-flex flex-col gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3">
  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
    Ticket code
  </span>

  <span className="font-mono text-3xl font-bold tracking-[0.2em] text-navy-900">
    {ticketCode}
  </span>

  <span className="text-xs text-slate-600">
    Show this code to the organizer at check-in.
  </span>
</div>
          <p className="mt-2 text-sm text-slate-600">
            {formatEventDate(event.date)} · {formatTimeRange(event.startTime, event.endTime)}
          </p>
          <p className="text-sm text-slate-600">{event.venue}</p>
          <p className="text-sm text-slate-600">
            Check-in {event.checkInStart.slice(11, 16)}–{event.checkInEnd.slice(11, 16)}
          </p>

          <div className="mt-6">
            <StatusRow label="Deposit" value={ticket.depositStatus} tone="success" detail={formatUsdc(ticket.depositUsdc)} />
            <StatusRow label="Check-in" value={ticket.checkedIn ? 'Checked in' : 'Not checked in'} tone={ticket.checkedIn ? 'success' : 'neutral'} />
            <StatusRow label="Refund" value={refund.label} tone={refund.tone} />
            {ticket.claimed && <StatusRow label="No-show share" value="Claimed" tone="success" />}
          </div>

          <div className="mt-5 space-y-1.5">
            <TxLink hash={txs.approveHash} label="Approve" />
            <TxLink hash={txs.registerHash} label="Register" />
            <TxLink hash={txs.checkInHash} label="Check-in refund" />
            <TxLink hash={txs.claimHash} label="Claim" />
            <TxLink hash={txs.refundHash} label="Cancellation refund" />
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-4 border-t border-slate-100 bg-slate-50 p-8 text-center md:border-l md:border-t-0">
          {canCheckIn && (
            <>
              <QrCode size={32} className="text-emerald-700" />
              <p className="max-w-[220px] text-sm text-slate-600">
                At the door, the organizer verifies you and shows a QR. Scan it, or use the button below.
              </p>
              <Button className="w-full" onClick={handleGetProof} disabled={action.busy}>
                {action.busy ? 'Looking up...' : 'Get my check-in proof'}
              </Button>
            </>
          )}
          {canClaim && (
            <>
              <Coins size={32} className="text-emerald-700" />
              <p className="max-w-[220px] text-sm text-slate-600">No-show deposits are split among attendees who checked in.</p>
              <Button className="w-full" onClick={handleClaim} disabled={action.busy || share === 0n}>
                {action.busy
                  ? 'Waiting for wallet and network...'
                  : share
                    ? `Claim ${formatUsdc(formatUnits(share, 6))}`
                    : 'Claim my share'}
              </Button>
            </>
          )}
          {canRefund && (
            <>
              <RotateCcw size={32} className="text-emerald-700" />
              <p className="max-w-[220px] text-sm text-slate-600">
                The organizer cancelled this event. Withdraw your full deposit, no penalty.
              </p>
              <Button className="w-full" onClick={handleRefund} disabled={action.busy}>
                {action.busy ? 'Waiting for wallet and network...' : `Get my ${formatUsdc(event.depositUsdc)} back`}
              </Button>
            </>
          )}
          {!canCheckIn && !canClaim && !canRefund && (
            <p className="max-w-[220px] text-sm text-slate-600">
              {ticket.checkedIn
                ? 'You checked in and your deposit was refunded.'
                : ticket.ticketStatus === 'CANCEL_REFUNDED'
                  ? 'The event was cancelled and your deposit was refunded.'
                  : event.onchainStatus === 'OPEN' && nowSec < event.checkInStartUnix
                    ? 'Check-in has not opened yet.'
                    : 'Nothing to do for this ticket.'}
            </p>
          )}
          {action.info && <p className="text-sm text-slate-600">{action.info}</p>}
          {action.error && (
            <p role="alert" className="text-sm font-medium text-rose-700">
              {action.error}
            </p>
          )}
        </div>
      </div>
    </Card>
  )
}
