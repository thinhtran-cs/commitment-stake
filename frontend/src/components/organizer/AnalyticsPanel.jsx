import { useEffect, useState } from 'react'
import { formatUnits } from 'viem'
import { BarChart3, Coins, Users } from 'lucide-react'
import { Card } from '../ui'
import { getEventOnChain } from '../../services/contracts'
import { formatUsdc } from '../../utils/format'

function StatTile({ icon: Icon, label, value, hint }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-500">
        <Icon size={16} className="text-emerald-700" />
        {label}
      </div>
      <p className="mt-3 text-3xl font-bold text-navy-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </Card>
  )
}

export default function AnalyticsPanel({ event, attendees }) {
    const isEnded = event.onchainStatus === 'FINALIZED'
const claimedCount = attendees.filter((attendee) => attendee.claimed).length

const [remainingOnChain, setRemainingOnChain] = useState(null)

useEffect(() => {
  if (!isEnded) {
    return undefined
  }

  let active = true

  getEventOnChain(event.eventId)
    .then((onchain) => {
      if (!active) return

      let remaining = 0n

      if (event.noShowRule === 'ATTENDEE_SPLIT') {
        remaining =
          onchain.noShowPool -
          BigInt(onchain.claimedCount) * onchain.sharePerAttendee

        if (remaining < 0n) remaining = 0n
      }

      setRemainingOnChain(remaining)
    })
    .catch((error) => {
      console.error('Unable to load on-chain settlement:', error)
      if (active) setRemainingOnChain(null)
    })

  return () => {
    active = false
  }
}, [event.eventId, event.noShowRule, isEnded, claimedCount])

  const registered = attendees.length
  const checkedIn = attendees.filter((attendee) => attendee.checkedIn).length
  const checkInRate = registered ? Math.round((checkedIn / registered) * 100) : 0
  const depositsHeld = attendees
    .filter((attendee) => attendee.refundStatus !== 'Refunded')
    .reduce((sum, attendee) => sum + attendee.depositUsdc, 0)
  const refunded = attendees
    .filter((attendee) => attendee.refundStatus === 'Refunded')
    .reduce((sum, attendee) => sum + attendee.depositUsdc, 0)
  const forfeited = attendees
    .filter((attendee) => attendee.refundStatus === 'Forfeited')
    .reduce((sum, attendee) => sum + attendee.depositUsdc, 0)
  const depositsHeldDisplay = isEnded
    ? remainingOnChain === null
      ? 'Unavailable'
      : formatUsdc(Number(formatUnits(remainingOnChain, 6)))
    : formatUsdc(depositsHeld)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatTile icon={Users} label="Registered" value={registered} hint={`${event.capacity} seat capacity`} />
        <StatTile icon={BarChart3} label="Checked in" value={checkedIn} hint={`${checkInRate}% check-in rate`} />
        <StatTile
          icon={Coins}
          label="Deposits held"
          value={depositsHeldDisplay}
          hint={isEnded ? 'Remaining after settlement' : 'Still in the contract'}
        />
        <StatTile
          icon={Coins}
          label={isEnded ? 'Forfeited' : 'Refunded'}
          value={isEnded ? formatUsdc(forfeited) : formatUsdc(refunded)}
          hint={isEnded ? `${formatUsdc(refunded)} refunded at check-in` : 'Returned at check-in'}
        />
      </div>

      <Card className="p-6 sm:p-8">
        <h2 className="text-xl">Attendance</h2>
        <p className="mt-1 text-sm text-slate-600">Share of registered attendees who checked in.</p>
        <div className="mt-6 h-4 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-600 transition-[width] duration-700 ease-out"
            style={{ width: `${checkInRate}%` }}
          />
        </div>
        <div className="mt-3 flex justify-between text-sm font-semibold">
          <span className="text-emerald-800">{checkedIn} checked in</span>
          <span className="text-slate-500">{registered - checkedIn} not yet checked in</span>
        </div>
      </Card>
    </div>
  )
}
