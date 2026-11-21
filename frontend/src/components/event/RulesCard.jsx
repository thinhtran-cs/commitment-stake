import { Card } from '../ui'
import { formatUsdc } from '../../utils/format'

const STEPS = [
  {
    title: 'Stake when you register',
    body: 'Your deposit is locked when you register for the event.',
  },
  {
    title: 'Check in at the door',
    body: 'Scan your ticket QR code with the organizer during the check-in window.',
  },
  {
    title: 'Refund after attendance',
    body: 'Checked-in attendees get their deposit back when the organizer finalizes the event.',
  },
  {
    title: 'No-shows forfeit',
    body: 'If you do not check in, the deposit is forfeited at finalization.',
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
