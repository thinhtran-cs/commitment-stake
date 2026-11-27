import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

const BUTTON_VARIANTS = {
  primary: 'bg-emerald-700 text-white shadow-sm shadow-emerald-700/20 hover:bg-emerald-800 hover:shadow-md',
  secondary: 'border border-slate-200 bg-white text-navy-900 hover:border-navy-300 hover:bg-slate-50',
  ghost: 'text-navy-700 hover:bg-navy-50',
  danger: 'bg-rose-700 text-white hover:bg-rose-800',
}

const BADGE_TONES = {
  success: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  warning: 'bg-amber-50 text-amber-900 ring-amber-600/25',
  danger: 'bg-rose-50 text-rose-800 ring-rose-600/20',
  info: 'bg-navy-50 text-navy-800 ring-navy-300',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-500/20',
}

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-navy-900 placeholder:text-slate-400 transition duration-200 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/15'

export function Button({ variant = 'primary', className = '', type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}

export function Badge({ tone = 'neutral', className = '', children }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export function Card({ className = '', ...props }) {
  return <div className={`rounded-2xl border border-slate-200/80 bg-white shadow-sm ${className}`} {...props} />
}

export function DemoTag() {
  return (
    <Badge tone="warning" className="uppercase tracking-wide">
      Fuji testnet
    </Badge>
  )
}

const EXPLORER_TX = 'https://explorer-test.avax.network/c-chain/tx/'

/** Link tới giao dịch trên explorer Fuji. */
export function TxLink({ hash, label = 'View transaction' }) {
  if (!hash) return null
  return (
    <a
      href={`${EXPLORER_TX}${hash}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 break-all font-mono text-xs font-semibold text-emerald-700 underline-offset-2 hover:underline"
    >
      {label}: {hash.slice(0, 10)}…{hash.slice(-6)} ↗
    </a>
  )
}

export function Field({ label, htmlFor, error, children }) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="block text-sm font-semibold text-navy-900">
        {label}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-sm font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center animate-fade-up">
      <div className="mb-4 rounded-2xl bg-emerald-50 p-3 text-emerald-700">
        <Icon size={24} />
      </div>
      <h3 className="text-lg font-bold text-navy-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-600">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function Modal({ open, title, onClose, children }) {
  useEffect(() => {
    if (!open) return undefined
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  // Portal ra body: <main> có animation (transform) tạo stacking context riêng,
  // nếu không thì header sticky (z-40) nằm đè lên lớp phủ của modal.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/50 backdrop-blur-sm animate-fade-in sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md animate-fade-up rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-lg font-bold text-navy-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-100 hover:text-navy-900"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
