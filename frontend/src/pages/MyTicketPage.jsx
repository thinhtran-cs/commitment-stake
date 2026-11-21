import { CalendarDays, Ticket, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDemo } from '../context/DemoContext'
import TicketCard from '../components/ticket/TicketCard'
import { Button, DemoTag, EmptyState } from '../components/ui'

function TicketPageSkeleton() {
  return <div className="h-80 animate-pulse rounded-2xl bg-slate-200" />
}

export default function MyTicketPage() {
  const { events, attendees, wallet, isLoading, isConnecting, walletError, connectWallet } = useDemo()

  if (isLoading) return <TicketPageSkeleton />

  if (!wallet) {
    return (
      <EmptyState
        icon={Wallet}
        title="Connect your wallet"
        description="Your tickets, deposit status and refunds appear here once your wallet is connected."
        action={
          <div className="flex flex-col items-center gap-3">
            <Button onClick={connectWallet} disabled={isConnecting}>
              <Wallet size={18} />
              {isConnecting ? 'Connecting wallet...' : 'Connect wallet'}
            </Button>
            {walletError && (
              <p role="alert" className="text-sm font-medium text-rose-700">
                {walletError}
              </p>
            )}
          </div>
        }
      />
    )
  }

  const tickets = attendees
    .filter((attendee) => attendee.wallet === wallet.address)
    .map((ticket) => ({ ticket, event: events.find((item) => item.id === ticket.eventId) }))
    .filter(({ event }) => Boolean(event))

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-bold uppercase tracking-wider text-emerald-700">Your registrations</p>
          <DemoTag />
        </div>
        <h1 className="text-3xl sm:text-4xl">My ticket</h1>
        <p className="max-w-2xl text-base leading-relaxed text-slate-600">
          At the door, the organizer verifies you and issues a QR for your wallet. Your deposit, check-in and refund are read live from the contract.
        </p>
      </section>

      {tickets.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title="No tickets yet"
          description="Register for an event to receive a ticket with your deposit details."
          action={
            <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800">
              <CalendarDays size={16} />
              Browse events
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {tickets.map(({ ticket, event }) => (
            <TicketCard key={ticket.id} ticket={ticket} event={event} />
          ))}
        </div>
      )}
    </div>
  )
}
