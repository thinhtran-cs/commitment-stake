
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Compass,
  LayoutDashboard,
  ShieldCheck,
  Ticket,
  Wallet,
} from 'lucide-react'

import { useDemo } from '../context/DemoContext'
import { shortAddress } from '../utils/format'

const NAV_ITEMS = [
  {
    to: '/',
    label: 'Explore',
    icon: Compass,
    end: true,
  },
  {
    to: '/tickets',
    label: 'My Ticket',
    icon: Ticket,
  },
  {
    to: '/organizer',
    label: 'Organizer',
    icon: LayoutDashboard,
  },
]

function navClass({ isActive }) {
  return `inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition duration-200 ${
    isActive
      ? 'bg-navy-900 text-white'
      : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900'
  }`
}

function mobileNavClass({ isActive }) {
  return `flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-semibold transition duration-200 ${
    isActive
      ? 'text-emerald-700'
      : 'text-slate-500 hover:text-navy-900'
  }`
}

export default function AppLayout() {
  const { wallet, isOrganizer, isConnecting, connectWallet } = useDemo()
  const location = useLocation()

  // Only approved organizers see the Organizer menu.
  const visibleNavItems = NAV_ITEMS.filter(
    (item) =>
      item.to !== '/organizer' || (wallet && isOrganizer)
  )

  return (
    <div className="min-h-screen">
      <div className="bg-navy-950 px-4 py-2 text-center text-xs font-semibold text-navy-100">
        Avalanche Fuji testnet demo: deposits use mUSDC test tokens with no real value.
      </div>

      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-navy-900 text-emerald-400">
              <ShieldCheck size={20} />
            </span>

            <span className="font-bold text-navy-900">
              Commitment Stake
            </span>
          </Link>

          {/* Desktop navigation */}
          <nav className="hidden items-center gap-1 md:flex">
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={navClass}
              >
                <item.icon size={16} />
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Wallet status */}
          {wallet ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900">
              <Wallet size={14} />
              {shortAddress(wallet.address)}
            </span>
          ) : (
            <button
              type="button"
              onClick={connectWallet}
              disabled={isConnecting}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-60"
            >
              <Wallet size={14} />
              {isConnecting ? 'Connecting...' : 'Connect wallet'}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-8 sm:px-6 md:pb-16 md:pt-10">
        <div
          key={location.pathname}
          className="animate-fade-up"
        >
          <Outlet />
        </div>
      </main>

      {/* Mobile navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden">
        {visibleNavItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={mobileNavClass}
          >
            <item.icon size={20} />
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
