import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ExternalLink, Wallet } from 'lucide-react'
import { useDemo } from '../context/DemoContext'
import { CORE_INSTALL_URL, NO_WALLET_MESSAGE } from '../services/blockchainService'

/** Nút "Connect wallet" trên header. Kết nối lỗi (chưa cài ví, từ chối...) thì hiện ngay dưới nút. */
export default function ConnectWalletButton() {
  const { isConnecting, walletError, connectWallet } = useDemo()
  const [showError, setShowError] = useState(false)
  const rootRef = useRef(null)
  const open = showError && Boolean(walletError) && !isConnecting

  useEffect(() => {
    if (!open) return undefined
    const handlePointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setShowError(false)
    }
    const handleKey = (event) => {
      if (event.key === 'Escape') setShowError(false)
    }
    document.addEventListener('mousedown', handlePointer)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      window.removeEventListener('keydown', handleKey)
    }
  }, [open])

  function handleClick() {
    setShowError(true)
    connectWallet()
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={handleClick}
        disabled={isConnecting}
        className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-60"
      >
        <Wallet size={14} />
        {isConnecting ? 'Connecting...' : 'Connect wallet'}
      </button>

      {open && (
        <div
          role="alert"
          className="absolute right-0 top-full z-50 mt-2 w-72 space-y-3 rounded-2xl border border-rose-200 bg-white p-4 text-sm shadow-xl animate-fade-up"
        >
          <p className="flex gap-2 font-medium text-rose-700">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            {walletError}
          </p>
          {walletError === NO_WALLET_MESSAGE && (
            <>
              <a
                href={CORE_INSTALL_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                <ExternalLink size={13} />
                Install Core Wallet
              </a>
              <p className="text-xs text-slate-500">
                On a phone, open this site inside the Core app&apos;s built-in browser.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
