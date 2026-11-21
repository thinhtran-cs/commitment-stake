import { useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { Button, Card, Field, inputClass } from '../ui'
import { EVENT_CATEGORIES } from '../../constants'
import { friendlyError } from '../../services/contracts'

const QR_TTL_MINUTES = [1, 2, 5, 10, 15, 30]

const pad = (n) => String(n).padStart(2, '0')
const toLocalInput = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`

/** Lịch ngắn để quay demo: mở check-in sau 1 phút, đóng đăng ký sau 12 phút, đóng check-in sau 15 phút. */
function demoSchedule() {
  const at = (minutes) => new Date(Date.now() + minutes * 60_000)
  const start = at(12)
  const end = at(75)
  // Ô ngày chỉ có một ngày: giờ kết thúc sang ngày hôm sau thì kẹp về 23:59 cùng ngày.
  const sameDay = toLocalInput(end).slice(0, 10) === toLocalInput(start).slice(0, 10)
  return {
    date: toLocalInput(start).slice(0, 10),
    startTime: toLocalInput(start).slice(11),
    endTime: sameDay ? toLocalInput(end).slice(11) : '23:59',
    registrationDeadline: toLocalInput(at(12)),
    checkInStart: toLocalInput(at(1)),
    checkInEnd: toLocalInput(at(15)),
    qrTtlMinutes: 5,
  }
}

const INITIAL_FORM = {
  title: '',
  category: EVENT_CATEGORIES[0],
  organizerName: 'Blockchain Society',
  date: '',
  startTime: '',
  endTime: '',
  venue: '',
  capacity: 40,
  depositUsdc: 3,
  description: '',
  registrationDeadline: '',
  checkInStart: '',
  checkInEnd: '',
  qrTtlMinutes: 10,
  noShowRule: 'ATTENDEE_SPLIT',
  fundWallet: '',
}

function validateForm(form) {
  const errors = {}
  if (!form.title.trim()) errors.title = 'Add a title for your event.'
  if (!form.organizerName.trim()) errors.organizerName = 'Add the organizer name.'
  if (!form.date) errors.date = 'Choose a date.'
  if (!form.startTime) errors.startTime = 'Choose a start time.'
  if (!form.endTime) errors.endTime = 'Choose an end time.'
  if (form.startTime && form.endTime && form.endTime <= form.startTime) {
    errors.endTime = 'End time must be after the start time.'
  }
  if (!form.venue.trim()) errors.venue = 'Add a venue.'
  if (!(Number(form.capacity) >= 1)) errors.capacity = 'Capacity must be at least 1 seat.'
  const deposit = Number(form.depositUsdc)
  if (!(deposit >= 2 && deposit <= 5)) errors.depositUsdc = 'Deposit must be between 2 and 5 mUSDC.'

  // Cùng điều kiện contract kiểm tra trong createEvent (InvalidConfig).
  const ms = (value) => (value ? new Date(value).getTime() : NaN)
  const start = form.date && form.startTime ? ms(`${form.date}T${form.startTime}`) : NaN
  const deadline = ms(form.registrationDeadline)
  const checkInStart = ms(form.checkInStart)
  const checkInEnd = ms(form.checkInEnd)
  if (Number.isNaN(deadline)) errors.registrationDeadline = 'Choose when registration closes.'
  else if (deadline <= Date.now()) errors.registrationDeadline = 'Registration must close in the future.'
  else if (!Number.isNaN(start) && deadline > start) errors.registrationDeadline = 'Registration must close before the event starts.'
  if (Number.isNaN(checkInStart)) errors.checkInStart = 'Choose when check-in opens.'
  if (Number.isNaN(checkInEnd)) errors.checkInEnd = 'Choose when check-in closes.'
  else if (checkInEnd <= checkInStart) errors.checkInEnd = 'Check-in must close after it opens.'
  else if (checkInEnd <= deadline) errors.checkInEnd = 'Check-in must close after registration closes.'
  if (form.fundWallet && !/^0x[0-9a-fA-F]{40}$/.test(form.fundWallet.trim())) errors.fundWallet = 'Enter a 0x wallet address or leave empty.'
  return errors
}

export default function CreateEventForm({ onCreate }) {
  const [form, setForm] = useState(INITIAL_FORM)
  const [errors, setErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)

  function updateField(event) {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validateForm(form)
    setErrors(nextErrors)
    setSubmitError(null)
    if (Object.keys(nextErrors).length > 0) return

    setIsSubmitting(true)
    try {
      await onCreate({ ...form, fundWallet: form.fundWallet.trim() })
    } catch (error) {
      console.error('Create event error:', error)
      setSubmitError(friendlyError(error))
      setIsSubmitting(false)
    }
  }

  return (
    <Card className="p-6 sm:p-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
          <CalendarPlus size={20} />
        </div>
        <div>
          <h2 className="text-xl">Create an event</h2>
          <p className="text-sm text-slate-600">Set the schedule, seats and deposit attendees will stake.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <Field label="Event title" htmlFor="title" error={errors.title}>
          <input id="title" name="title" value={form.title} onChange={updateField} className={inputClass} placeholder="e.g. Intro to Zero-Knowledge Proofs" />
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Category" htmlFor="category">
            <select id="category" name="category" value={form.category} onChange={updateField} className={inputClass}>
              {EVENT_CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </Field>
          <Field label="Organizer" htmlFor="organizerName" error={errors.organizerName}>
            <input id="organizerName" name="organizerName" value={form.organizerName} onChange={updateField} className={inputClass} />
          </Field>
        </div>

        <div className="grid gap-6 sm:grid-cols-3">
          <Field label="Date" htmlFor="date" error={errors.date}>
            <input id="date" name="date" type="date" value={form.date} onChange={updateField} className={inputClass} />
          </Field>
          <Field label="Start time" htmlFor="startTime" error={errors.startTime}>
            <input id="startTime" name="startTime" type="time" value={form.startTime} onChange={updateField} className={inputClass} />
          </Field>
          <Field label="End time" htmlFor="endTime" error={errors.endTime}>
            <input id="endTime" name="endTime" type="time" value={form.endTime} onChange={updateField} className={inputClass} />
          </Field>
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-navy-900">Registration and check-in (locked on-chain)</p>
            <Button variant="secondary" className="px-3 py-2 text-xs" onClick={() => setForm((previous) => ({ ...previous, ...demoSchedule() }))}>
              Fill short demo schedule
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Registration closes" htmlFor="registrationDeadline" error={errors.registrationDeadline}>
              <input id="registrationDeadline" name="registrationDeadline" type="datetime-local" value={form.registrationDeadline} onChange={updateField} className={inputClass} />
            </Field>
            <Field label="Check-in opens" htmlFor="checkInStart" error={errors.checkInStart}>
              <input id="checkInStart" name="checkInStart" type="datetime-local" value={form.checkInStart} onChange={updateField} className={inputClass} />
            </Field>
            <Field label="Check-in closes" htmlFor="checkInEnd" error={errors.checkInEnd}>
              <input id="checkInEnd" name="checkInEnd" type="datetime-local" value={form.checkInEnd} onChange={updateField} className={inputClass} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="QR code valid for" htmlFor="qrTtlMinutes">
              <select id="qrTtlMinutes" name="qrTtlMinutes" value={form.qrTtlMinutes} onChange={updateField} className={inputClass}>
                {QR_TTL_MINUTES.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} min
                  </option>
                ))}
              </select>
            </Field>
            <Field label="No-show deposits go to" htmlFor="noShowRule">
              <select id="noShowRule" name="noShowRule" value={form.noShowRule} onChange={updateField} className={inputClass}>
                <option value="ATTENDEE_SPLIT">Split among attendees</option>
                <option value="EVENT_FUND">Event fund wallet</option>
              </select>
            </Field>
            <Field label="Fund wallet (optional)" htmlFor="fundWallet" error={errors.fundWallet}>
              <input id="fundWallet" name="fundWallet" value={form.fundWallet} onChange={updateField} className={inputClass} placeholder="Defaults to your wallet" />
            </Field>
          </div>
        </div>

        <Field label="Venue" htmlFor="venue" error={errors.venue}>
          <input id="venue" name="venue" value={form.venue} onChange={updateField} className={inputClass} placeholder="e.g. Engineering Hall, Room 204" />
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Seat capacity" htmlFor="capacity" error={errors.capacity}>
            <input id="capacity" name="capacity" type="number" min="1" value={form.capacity} onChange={updateField} className={inputClass} />
          </Field>
          <Field label="Deposit per seat (2–5 mUSDC)" htmlFor="depositUsdc" error={errors.depositUsdc}>
            <input id="depositUsdc" name="depositUsdc" type="number" min="2" max="5" step="0.5" value={form.depositUsdc} onChange={updateField} className={inputClass} />
          </Field>
        </div>

        <Field label="Description" htmlFor="description">
          <textarea id="description" name="description" rows={4} value={form.description} onChange={updateField} className={`${inputClass} resize-y`} placeholder="What will attendees learn or do?" />
        </Field>

        {submitError && (
          <p role="alert" className="text-sm font-medium text-rose-700">
            {submitError}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-end">
          <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
            {isSubmitting ? 'Waiting for wallet and network...' : 'Publish event on Fuji'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
