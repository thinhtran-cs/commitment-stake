import { useEffect, useState } from 'react'
import { Check, Copy, QrCode } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Badge, Card } from '../ui'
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

function TransactionReference({ txHash }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return undefined
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(txHash)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="mt-5 rounded-2xl bg-slate-50 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Deposit reference (demo)</p>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy deposit reference"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className="mt-2 break-all font-mono text-xs leading-relaxed text-navy-800">{txHash}</p>
      <p className="mt-2 text-xs text-slate-500">Not an on-chain transaction. Preview placeholder only.</p>
    </div>
  )
}

export default function TicketCard({ ticket, event }) {
  const eventStatus = EVENT_STATUS_META[event.status]
  const refund = REFUND_META[ticket.refundStatus]
  const checkInTone = ticket.checkedIn ? 'success' : 'neutral'

  return (
    <Card className="overflow-hidden">
      <div className="grid md:grid-cols-[1fr_280px]">
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap gap-2">
            <Badge tone="info">Ticket</Badge>
            <Badge tone={eventStatus.tone}>{eventStatus.label}</Badge>
          </div>
          <h2 className="mt-4 text-xl">{event.title}</h2>
          <p className="mt-2 text-sm text-slate-600">
            {formatEventDate(event.date)} · {formatTimeRange(event.startTime, event.endTime)}
          </p>
          <p className="text-sm text-slate-600">{event.venue}</p>

          <div className="mt-6">
            <StatusRow label="Deposit" value={ticket.depositStatus} tone="success" detail={formatUsdc(ticket.depositUsdc)} />
            <StatusRow label="Check-in" value={ticket.checkedIn ? 'Checked in' : 'Not checked in'} tone={checkInTone} />
            <StatusRow label="Refund" value={refund.label} tone={refund.tone} />
          </div>

          <TransactionReference txHash={ticket.txHash} />
        </div>

        <div className="flex flex-col items-center justify-center gap-4 border-t border-slate-100 bg-slate-50 p-8 md:border-l md:border-t-0">
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <QRCodeSVG value={`commitment-stake:ticket:${ticket.id}`} size={184} fgColor="#0f2440" level="M" />
          </div>
          <p className="flex items-center gap-2 text-center text-sm font-semibold text-navy-900">
            <QrCode size={16} className="text-emerald-700" />
            Show at check-in
          </p>
          <p className="max-w-[220px] text-center text-xs leading-relaxed text-slate-500">
            Demo ticket code. Organizers scan this during the active check-in window.
          </p>
        </div>
      </div>
    </Card>
  )
}
