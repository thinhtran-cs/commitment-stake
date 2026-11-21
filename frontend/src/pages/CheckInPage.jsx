import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CheckCircle2, Clock, QrCode, Wallet } from 'lucide-react'
import { useDemo } from '../context/DemoContext'
import { parseCheckInLink } from '../services/backendApi'
import { friendlyError } from '../services/contracts'
import { Badge, Button, Card, EmptyState, TxLink } from '../components/ui'
import { formatCountdown, formatUsdc, shortAddress } from '../utils/format'

/** Trang mở từ QR: /checkin?eventId=&attendee=&nonce=&deadline=&signature= */
export default function CheckInPage() {
  const { search } = useLocation()
  const { events, wallet, isConnecting, walletError, connectWallet, checkIn } = useDemo()
  const proof = parseCheckInLink(search)
  const [now, setNow] = useState(() => Date.now())
  const [state, setState] = useState({ busy: false, error: null, hash: null })

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])

  if (!proof) {
    return (
      <EmptyState
        icon={QrCode}
        title="Invalid check-in link"
        description="This link is incomplete. Ask the organizer to issue a new QR code."
      />
    )
  }

  const event = events.find((item) => item.id === String(proof.eventId))
  const remainingMs = Math.max(Number(proof.deadline) * 1000 - now, 0)
  const isWrongWallet = wallet && wallet.address.toLowerCase() !== proof.attendee.toLowerCase()

  async function handleCheckIn() {
    setState({ busy: true, error: null, hash: null })
    try {
      const hash = await checkIn(proof)
      setState({ busy: false, error: null, hash })
    } catch (error) {
      console.error('Check-in error:', error)
      setState({ busy: false, error: friendlyError(error), hash: null })
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <Card className="space-y-6 p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-emerald-700">Check-in</p>
            <h1 className="mt-2 text-2xl">{event?.title ?? `Event #${proof.eventId}`}</h1>
          </div>
          {state.hash ? (
            <Badge tone="success">Checked in</Badge>
          ) : remainingMs > 0 ? (
            <Badge tone="info">Valid</Badge>
          ) : (
            <Badge tone="danger">Expired</Badge>
          )}
        </div>

        <div className="space-y-2 rounded-2xl bg-slate-50 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">For wallet</span>
            <span className="font-mono font-semibold text-navy-900">{shortAddress(proof.attendee)}</span>
          </div>
          {event && (
            <div className="flex justify-between">
              <span className="text-slate-600">Deposit returned</span>
              <span className="font-semibold text-navy-900">{formatUsdc(event.depositUsdc)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-600">QR expires in</span>
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-navy-900">
              <Clock size={14} />
              {formatCountdown(remainingMs)}
            </span>
          </div>
        </div>

        {state.hash ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 size={40} className="mx-auto text-emerald-600" />
            <p className="font-semibold text-navy-900">Your deposit is back in your wallet.</p>
            <TxLink hash={state.hash} label="Check-in transaction" />
            <Link to="/tickets" className="block text-sm font-semibold text-emerald-700 hover:text-emerald-800">
              View my ticket
            </Link>
          </div>
        ) : !wallet ? (
          <Button className="w-full" onClick={connectWallet} disabled={isConnecting}>
            <Wallet size={18} />
            {isConnecting ? 'Connecting wallet...' : 'Connect wallet to check in'}
          </Button>
        ) : (
          <Button className="w-full" onClick={handleCheckIn} disabled={state.busy || isWrongWallet || remainingMs === 0}>
            {state.busy ? 'Waiting for wallet and network...' : 'Check in and get my deposit back'}
          </Button>
        )}

        {isWrongWallet && !state.hash && (
          <p role="alert" className="text-sm font-medium text-rose-700">
            This QR belongs to {shortAddress(proof.attendee)}. Switch to that account in Core.
          </p>
        )}
        {(state.error || walletError) && (
          <p role="alert" className="text-sm font-medium text-rose-700">
            {state.error || walletError}
          </p>
        )}
      </Card>
    </div>
  )
}
