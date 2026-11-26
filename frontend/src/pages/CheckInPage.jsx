
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CheckCircle2, Clock, Copy, QrCode, Wallet } from 'lucide-react'
import { useDemo } from '../context/DemoContext'
import { parseCheckInLink } from '../services/backendApi'
import { friendlyError } from '../services/contracts'
import { Badge, Button, Card, EmptyState, TxLink } from '../components/ui'
import { formatCountdown, formatUsdc, shortAddress } from '../utils/format'

/**
 * Check-in page opened from a QR code.
 * /checkin?eventId=&attendee=&nonce=&deadline=&signature=
 */
export default function CheckInPage() {
  const { search } = useLocation()

  const {
    events,
    wallet,
    isConnecting,
    walletError,
    connectWallet,
    checkIn,
  } = useDemo()

  const proof = parseCheckInLink(search)

  const [now, setNow] = useState(() => Date.now())

  const [state, setState] = useState({
    busy: false,
    error: null,
    hash: null,
  })

  const [copied, setCopied] = useState(false)

  // Detect whether a wallet provider is available in this browser.
  const hasWalletProvider =
    typeof window !== 'undefined' &&
    Boolean(
      window.avalanche?.request ||
      window.ethereum?.request
    )

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch (error) {
      console.error('Unable to copy check-in link:', error)
      setCopied(false)
    }
  }

  if (!proof) {
    return (
      <EmptyState
        icon={QrCode}
        title="Invalid check-in link"
        description="This link is incomplete. Ask the organizer to issue a new QR code."
      />
    )
  }

  const event = events.find(
    (item) => item.id === String(proof.eventId)
  )

  const remainingMs = Math.max(
    Number(proof.deadline) * 1000 - now,
    0
  )

  const isWrongWallet =
    wallet &&
    wallet.address.toLowerCase() !== proof.attendee.toLowerCase()

  async function handleCheckIn() {
    setState({
      busy: true,
      error: null,
      hash: null,
    })

    try {
      const hash = await checkIn(proof)

      setState({
        busy: false,
        error: null,
        hash,
      })
    } catch (error) {
      console.error('Check-in error:', error)

      setState({
        busy: false,
        error: friendlyError(error),
        hash: null,
      })
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <Card className="space-y-6 p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-emerald-700">
              Check-in
            </p>

            <h1 className="mt-2 text-2xl">
              {event?.title ?? `Event #${proof.eventId}`}
            </h1>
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
          <div className="flex justify-between gap-3">
            <span className="text-slate-600">
              For wallet
            </span>

            <span className="font-mono font-semibold text-navy-900">
              {shortAddress(proof.attendee)}
            </span>
          </div>

          {event && (
            <div className="flex justify-between gap-3">
              <span className="text-slate-600">
                Deposit returned
              </span>

              <span className="font-semibold text-navy-900">
                {formatUsdc(event.depositUsdc)}
              </span>
            </div>
          )}

          <div className="flex justify-between gap-3">
            <span className="text-slate-600">
              QR expires in
            </span>

            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-navy-900">
              <Clock size={14} />
              {formatCountdown(remainingMs)}
            </span>
          </div>
        </div>

        {state.hash ? (
          <div className="space-y-3 text-center">
            <CheckCircle2
              size={40}
              className="mx-auto text-emerald-600"
            />

            <p className="font-semibold text-navy-900">
              Your deposit is back in your wallet.
            </p>

            <TxLink
              hash={state.hash}
              label="Check-in transaction"
            />

            <Link
              to="/tickets"
              className="block text-sm font-semibold text-emerald-700 hover:text-emerald-800"
            >
              View my ticket
            </Link>
          </div>
        ) : !wallet ? (
          <div className="space-y-4">
            {!hasWalletProvider && (
              <div
                role="status"
                className="rounded-2xl border border-amber-200 bg-amber-50 p-4"
              >
                <div className="flex items-center gap-2">
                  <Wallet
                    size={18}
                    className="text-amber-700"
                  />

                  <p className="font-semibold text-amber-900">
                    Wallet not detected
                  </p>
                </div>

                <p className="mt-2 text-sm leading-relaxed text-amber-900">
                  To check in, open this link inside the Core
                  app browser on your phone, or use a computer
                  with the Core Wallet extension installed.
                </p>

                <p className="mt-2 text-xs text-amber-800">
                  Make sure you use the same wallet that
                  registered for this event.
                </p>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100"
                >
                  <Copy size={16} />
                  {copied ? 'Link copied!' : 'Copy check-in link'}
                </button>
              </div>
            )}

            <Button
              className="w-full"
              onClick={connectWallet}
              disabled={
                isConnecting ||
                !hasWalletProvider ||
                remainingMs === 0
              }
            >
              <Wallet size={18} />
              {isConnecting
                ? 'Connecting wallet...'
                : 'Connect wallet to check in'}
            </Button>
          </div>
        ) : (
          <Button
            className="w-full"
            onClick={handleCheckIn}
            disabled={
              state.busy ||
              isWrongWallet ||
              remainingMs === 0
            }
          >
            {state.busy
              ? 'Waiting for wallet and network...'
              : 'Check in and get my deposit back'}
          </Button>
        )}

        {isWrongWallet && !state.hash && (
          <p
            role="alert"
            className="text-sm font-medium text-rose-700"
          >
            This QR belongs to {shortAddress(proof.attendee)}.
            Switch to that account in Core.
          </p>
        )}

        {(state.error || walletError) && (
          <p
            role="alert"
            className="text-sm font-medium text-rose-700"
          >
            {state.error || walletError}
          </p>
        )}
      </Card>
    </div>
  )
}
