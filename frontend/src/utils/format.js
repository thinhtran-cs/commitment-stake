import { formatUnits } from 'viem'

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

export function formatEventDate(isoDate) {
  return dateFormatter.format(new Date(`${isoDate}T00:00:00`))
}

export function formatTime(time24) {
  const [hours, minutes] = time24.split(':').map(Number)
  const period = hours >= 12 ? 'PM' : 'AM'
  const hour12 = ((hours + 11) % 12) + 1
  return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`
}

export function formatTimeRange(startTime, endTime) {
  return `${formatTime(startTime)} - ${formatTime(endTime)}`
}

export function shortAddress(address) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

export function formatUsdc(amount) {
  return `${Number(amount).toLocaleString('en-US')} mUSDC`
}

export function formatCountdown(ms) {
  const totalSeconds = Math.ceil(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  return `${minutes}:${String(totalSeconds % 60).padStart(2, '0')}`
}

/** Số dư đọc từ chain (bigint, đơn vị nhỏ nhất). null = đang tải. */
export function formatUsdcRaw(raw) {
  return raw === null || raw === undefined ? '…' : formatUsdc(formatUnits(raw, 6))
}

export function formatAvaxRaw(raw) {
  return raw === null || raw === undefined ? '…' : `${Number(formatUnits(raw, 18)).toFixed(3)} AVAX`
}
