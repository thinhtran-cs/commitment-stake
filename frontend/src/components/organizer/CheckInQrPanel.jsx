import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Clock, QrCode, RefreshCw } from 'lucide-react'
import { Badge, Button, Card } from '../ui'
import { CHECK_IN_VALIDITY_OPTIONS } from '../../constants'
import { formatCountdown } from '../../utils/format'

function createCheckInToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export default function CheckInQrPanel({ event }) {
  const [validitySeconds, setValiditySeconds] = useState(60)
  const [session, setSession] = useState(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!session) return undefined
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [session])

  const remainingMs = session ? Math.max(session.expiresAt - now, 0) : 0
  const isActive = Boolean(session) && remainingMs > 0
  const progress = session ? (remainingMs / (session.validitySeconds * 1000)) * 100 : 0

  function generateCode() {
    const issuedAt = Date.now()
    setNow(issuedAt)
    setSession({
      token: createCheckInToken(),
      validitySeconds,
      expiresAt: issuedAt + validitySeconds * 1000,
    })
  }

  const payload = session
    ? `commitment-stake:checkin:${event.id}:${session.token}:${session.expiresAt}`
    : ''

  return (
    <Card className="space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg">Check-in code</h2>
          <p className="mt-1 text-sm text-slate-600">Display at the door. Attendees scan it with their ticket.</p>
        </div>
        {isActive ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-navy-900">Code validity</p>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Code validity">
          {CHECK_IN_VALIDITY_OPTIONS.map((option) => {
            const isSelected = validitySeconds === option.seconds
            return (
              <button
                key={option.seconds}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setValiditySeconds(option.seconds)}
                className={`rounded-xl px-2 py-2.5 text-sm font-semibold transition duration-200 ${
                  isSelected
                    ? 'bg-navy-900 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-navy-300 hover:text-navy-900'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex min-h-72 flex-col items-center justify-center gap-5 rounded-2xl bg-slate-50 p-6">
        {isActive ? (
          <>
            <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
              <QRCodeSVG value={payload} size={192} fgColor="#0f2440" level="M" />
            </div>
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
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="grid size-14 place-items-center rounded-2xl bg-white text-emerald-700 shadow-sm">
              <QrCode size={26} />
            </div>
            <p className="text-sm text-slate-600">
              {session ? 'This code has expired. Generate a new one.' : 'No active code. Generate one to start check-in.'}
            </p>
          </div>
        )}
      </div>

      <Button className="w-full" onClick={generateCode}>
        <RefreshCw size={16} />
        {isActive ? 'Generate new code' : 'Generate check-in code'}
      </Button>

      <p className="text-xs leading-relaxed text-slate-500">Demo code: not signed or verified against any blockchain.</p>
    </Card>
  )
}
