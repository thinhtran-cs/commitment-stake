import { Card } from '../ui'
import { formatUsdc } from '../../utils/format'

const STEPS = [
  {
    title: 'Stake when you register',
    body: 'Your deposit is locked in the smart contract when you register.',
  },
  {
    title: 'Get verified at the door',
    body: 'During the check-in window, staff confirm you are there and show a QR code signed for your wallet only.',
  },
  {
    title: 'Refund right away',
    body: 'Scanning it sends a check-in transaction that returns your full deposit immediately.',
  },
  {
    title: 'No-shows are settled after check-in closes',
    body: 'Unclaimed deposits are either split among attendees who checked in or sent to the published event fund, as set when the event was created.',
  },
]

export default function RulesCard({ depositUsdc }) {
  return (
    <Card className="p-6 sm:p-8">
      <h2 className="text-xl">How the deposit works</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        Each seat requires a {formatUsdc(depositUsdc)} commitment. Show up and it comes back; no-show and it is forfeited.
      </p>
      <ol className="mt-6 space-y-5">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-700 text-sm font-bold text-white">
              {index + 1}
            </span>
            <div>
              <p className="font-semibold text-navy-900">{step.title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}
