import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Coins, Droplets, ExternalLink, ShieldCheck, Ticket, Wallet } from 'lucide-react'
import { Badge, Button, Card, Modal, TxLink } from '../ui'
import { useDemo } from '../../context/DemoContext'
import { formatUsdc, formatUsdcRaw, shortAddress } from '../../utils/format'
import { NETWORK } from '../../services/blockchainService'
import { AVAX_FAUCET_URL, friendlyError } from '../../services/contracts'

export default function RegisterPanel({
  event,
  seatsLeft,
  myAttendee,
  wallet,
  isConnecting,
  walletError,
  onConnect,
  onRegister,
}) {
  const navigate = useNavigate()
  const { walletBalance, getTestTokens } = useDemo()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [faucet, setFaucet] = useState({ busy: false, error: null, hash: null })

  const isOpen = event.status === 'open'
  const isFull = seatsLeft <= 0
  // null = số dư chưa tải xong: chưa kết luận là thiếu.
  const needsUsdc = walletBalance.usdc !== null && walletBalance.usdc < BigInt(event.depositAmountRaw)
  const needsGas = walletBalance.avax === 0n

  async function handleFaucet() {
    setFaucet({ busy: true, error: null, hash: null })
    try {
      setFaucet({ busy: false, error: null, hash: await getTestTokens() })
    } catch (error) {
      console.error('Faucet error:', error)
      setFaucet({ busy: false, error: friendlyError(error), hash: null })
    }
  }

  async function handleConfirm() {
    setIsSubmitting(true)
    setSubmitError(null)
    try {
      await onRegister(event)
      navigate('/tickets')
    } catch (error) {
      console.error('Register error:', error)
      setSubmitError(friendlyError(error))
      setIsSubmitting(false)
    }
  }

  function renderPrimaryAction() {
    if (myAttendee) {
      return (
        <Link to="/tickets" className="block">
          <Button className="w-full">
            <Ticket size={18} />
            View my ticket
          </Button>
        </Link>
      )
    }
    if (!isOpen) return <Button className="w-full" disabled>Registration closed</Button>
    if (isFull) return <Button className="w-full" disabled>Event is full</Button>
    if (!wallet) {
      return (
        <Button className="w-full" onClick={onConnect} disabled={isConnecting}>
          <Wallet size={18} />
          {isConnecting ? 'Connecting wallet...' : 'Connect wallet to register'}
        </Button>
      )
    }
    if (needsUsdc) {
      return (
        <div className="space-y-3">
          <p className="rounded-xl bg-amber-50 p-3 text-sm leading-relaxed text-amber-900">
            You need {formatUsdc(event.depositUsdc)} to register. This wallet has {formatUsdcRaw(walletBalance.usdc)}.
          </p>
          <Button className="w-full" onClick={handleFaucet} disabled={faucet.busy}>
            <Droplets size={18} />
            {faucet.busy ? 'Waiting for wallet and network...' : 'Get 10 test mUSDC'}
          </Button>
        </div>
      )
    }
    return (
      <Button className="w-full" onClick={() => setConfirmOpen(true)}>
        Register and deposit {formatUsdc(event.depositUsdc)}
      </Button>
    )
  }

  return (
    <Card className="space-y-6 p-6 sm:p-7">
      <div className="space-y-1">
        <p className="text-sm font-semibold text-slate-500">Stake deposit</p>
        <p className="text-3xl font-bold text-navy-900">{formatUsdc(event.depositUsdc)}</p>
        <p className="text-sm text-slate-600">
          {isFull ? 'No seats left' : `${seatsLeft} of ${event.capacity} seats available`}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-navy-900 text-emerald-400">
              <Wallet size={18} />
            </div>
            <div>
              <p className="text-sm font-semibold text-navy-900">
                {wallet ? shortAddress(wallet.address) : 'No wallet connected'}
              </p>
              <p className="text-xs text-slate-500">
                {NETWORK.name}
                {wallet && ` · ${formatUsdcRaw(walletBalance.usdc)}`}
              </p>
            </div>
          </div>
          {wallet && <Badge tone="success">Connected</Badge>}
        </div>
      </div>

      {walletError && (
        <p role="alert" className="text-sm font-medium text-rose-700">
          {walletError}
        </p>
      )}

      {renderPrimaryAction()}

      {faucet.hash && <TxLink hash={faucet.hash} label="Faucet" />}
      {faucet.error && (
        <p role="alert" className="text-sm font-medium text-rose-700">
          {faucet.error}
        </p>
      )}
      {wallet && needsGas && !myAttendee && (
        <a
          href={AVAX_FAUCET_URL}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
        >
          <ExternalLink size={14} />
          This wallet has no AVAX for gas. Get test AVAX from the Fuji faucet
        </a>
      )}

      <ul className="space-y-2.5 text-sm text-slate-600">
        <li className="flex gap-2.5">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-600" />
          Deposit is refunded when you check in at the event.
        </li>
        <li className="flex gap-2.5">
          <Coins size={16} className="mt-0.5 shrink-0 text-emerald-600" />
          If you miss check-in, your deposit goes to the no-show pool.
        </li>
      </ul>

      <Modal open={confirmOpen} title="Confirm your deposit" onClose={() => !isSubmitting && setConfirmOpen(false)}>
        <div className="space-y-5">
          <div className="rounded-2xl bg-slate-50 p-4 text-sm">
            <div className="flex justify-between py-1.5">
              <span className="text-slate-600">Event</span>
              <span className="max-w-[60%] text-right font-semibold text-navy-900">{event.title}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-600">Deposit</span>
              <span className="font-semibold text-navy-900">{formatUsdc(event.depositUsdc)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-600">Wallet</span>
              <span className="font-semibold text-navy-900">{wallet && shortAddress(wallet.address)}</span>
            </div>
          </div>

          <p className="rounded-xl bg-amber-50 p-3 text-sm leading-relaxed text-amber-900">
            Core will ask you to confirm up to two transactions: <b>approve</b> (let the contract take the deposit) and <b>register</b>. Fees are paid in test AVAX.
          </p>

          {submitError && (
            <p role="alert" className="text-sm font-medium text-rose-700">
              {submitError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleConfirm} disabled={isSubmitting}>
              {isSubmitting ? 'Waiting for wallet and network...' : 'Confirm and register'}
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  )
}
