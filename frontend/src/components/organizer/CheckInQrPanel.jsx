import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Clock, ExternalLink, QrCode } from 'lucide-react'
import { Badge, Card } from '../ui'
import { formatCountdown, shortAddress } from '../../utils/format'

/**
 * Hiện bằng chứng check-in (chữ ký EIP-712 do backend cấp) dưới dạng QR.
 * QR là đường link tới trang /checkin; chỉ đúng ví attendee dùng được, và chỉ trước hạn deadline.
 */
export default function CheckInQrPanel({ event, proof, canIssue }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!proof) return undefined
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [proof])

  const totalMs = event.qrTtlSeconds * 1000
  const remainingMs = proof ? Math.max(proof.deadline * 1000 - now, 0) : 0
  const isActive = Boolean(proof) && remainingMs > 0
  const progress = proof ? Math.min((remainingMs / totalMs) * 100, 100) : 0

  return (
    <Card className="space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg">Check-in QR</h2>
          <p className="mt-1 text-sm text-slate-600">
            Verify the person at the door, then press <b>Issue QR</b> next to their wallet. The attendee scans it to get the
            deposit back.
          </p>
        </div>
        {isActive ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
      </div>

      <div className="flex min-h-72 flex-col items-center justify-center gap-5 rounded-2xl bg-slate-50 p-6">
        {isActive ? (
          <>
            <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
              <QRCodeSVG value={proof.checkInUrl} size={208} fgColor="#0f2440" level="M" />
            </div>
            <p className="text-sm font-semibold text-navy-900">For wallet {shortAddress(proof.attendee)}</p>
            <div className="w-full max-w-[240px] space-y-2">
              <div className="flex items-center justify-center gap-2 text-navy-900">
                <Clock size={16} className="text-emerald-700" />
                <span className="font-mono text-lg font-bold">{formatCountdown(remainingMs)}</span>
                <span className="text-sm text-slate-600">remaining</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-500 ease-linear" style={{ width: `${progress}%` }} />
              </div>
            </div>
            <a
              href={proof.checkInUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
            >
              <ExternalLink size={14} />
              Open check-in link
            </a>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="grid size-14 place-items-center rounded-2xl bg-white text-emerald-700 shadow-sm">
              <QrCode size={26} />
            </div>
            <p className="text-sm text-slate-600">
              {!canIssue
                ? 'Check-in is not open for this event right now.'
                : proof
                  ? 'This QR has expired. Issue a new one.'
                  : 'No active QR. Issue one from the attendee list.'}
            </p>
          </div>
        )}
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        Signed with EIP-712 by the check-in signer. Valid for {Math.round(event.qrTtlSeconds / 60)} min, only for this wallet
        and only once.
      </p>
    </Card>
  )
}
