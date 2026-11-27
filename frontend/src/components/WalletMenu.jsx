import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Copy, Droplets, ExternalLink, Wallet } from 'lucide-react'
import { useDemo } from '../context/DemoContext'
import { AVAX_FAUCET_URL, friendlyError } from '../services/contracts'
import { formatAvaxRaw, formatUsdcRaw, shortAddress } from '../utils/format'
import { Button, TxLink } from './ui'

/** Nút ví trên header: địa chỉ, số dư, faucet mUSDC và link faucet AVAX. */
export default function WalletMenu() {
  const { wallet, walletBalance, getTestTokens } = useDemo()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [faucet, setFaucet] = useState({ busy: false, error: null, hash: null })
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const handlePointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const handleKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointer)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      window.removeEventListener('keydown', handleKey)
    }
  }, [open])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(wallet.address)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch (error) {
      console.error('Copy address error:', error)
    }
  }

  async function handleFaucet() {
    setFaucet({ busy: true, error: null, hash: null })
    try {
      setFaucet({ busy: false, error: null, hash: await getTestTokens() })
    } catch (error) {
      console.error('Faucet error:', error)
      setFaucet({ busy: false, error: friendlyError(error), hash: null })
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100"
      >
        <Wallet size={14} />
        {shortAddress(wallet.address)}
        <span className="hidden border-l border-emerald-200 pl-2 sm:inline">{formatUsdcRaw(walletBalance.usdc)}</span>
        <ChevronDown size={14} className={`transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Wallet"
          className="absolute right-0 top-full z-50 mt-2 w-72 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-xl animate-fade-up"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Connected wallet</p>
              <p className="mt-0.5 font-mono font-semibold text-navy-900">{shortAddress(wallet.address)}</p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <div className="space-y-1.5 rounded-xl bg-slate-50 p-3">
            <div className="flex justify-between">
              <span className="text-slate-600">Deposit token</span>
              <span className="font-semibold text-navy-900">{formatUsdcRaw(walletBalance.usdc)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Gas</span>
              <span className="font-semibold text-navy-900">{formatAvaxRaw(walletBalance.avax)}</span>
            </div>
          </div>

          <Button className="w-full py-2.5" onClick={handleFaucet} disabled={faucet.busy}>
            <Droplets size={16} />
            {faucet.busy ? 'Waiting for wallet and network...' : 'Get 10 test mUSDC'}
          </Button>
          {faucet.hash && <TxLink hash={faucet.hash} label="Faucet" />}
          {faucet.error && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {faucet.error}
            </p>
          )}

          <a
            href={AVAX_FAUCET_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <ExternalLink size={13} />
            Need test AVAX for gas? Open the Fuji faucet
          </a>
          <p className="text-xs text-slate-500">Test tokens on Fuji only. They have no real value.</p>
        </div>
      )}
    </div>
  )
}
