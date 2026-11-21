
import { Navigate, Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useDemo } from '../context/DemoContext'

// UI-only guard.
// Backend and smart contract must enforce real permissions.

export default function RequireOrganizer({ children }) {
  const { wallet, isRestoring, isOrganizer, isRoleLoading } = useDemo()

  if (isRestoring) {
    return (
      <p className="py-16 text-center text-slate-600" role="status">
        Connecting wallet...
      </p>
    )
  }

  if (!wallet) {
    return <Navigate to="/" replace />
  }

  if (isRoleLoading) {
    return (
      <p
        className="py-16 text-center text-slate-600"
        role="status"
      >
        Checking organizer access...
      </p>
    )
  }

  if (!isOrganizer) {
    return (
      <section className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <ShieldAlert
          className="mx-auto text-rose-600"
          size={40}
          aria-hidden="true"
        />

        <h1 className="mt-4 text-2xl font-bold text-navy-900">
          Access denied
        </h1>

        <p className="mt-3 text-slate-600">
          Only approved organizers can access this dashboard.
        </p>

        <Link
          to="/"
          className="mt-6 inline-flex rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800"
        >
          Back to events
        </Link>
      </section>
    )
  }

  return children
}
