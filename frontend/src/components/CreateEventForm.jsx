import { useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { Button, Card, Field, inputClass } from '../ui'
import { EVENT_CATEGORIES } from '../../constants'

const INITIAL_FORM = {
  title: '',
  category: EVENT_CATEGORIES[0],
  organizerName: 'Blockchain Society',
  date: '',
  startTime: '',
  endTime: '',
  venue: '',
  capacity: 40,
  depositUsdc: 10,
  description: '',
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
  if (!(Number(form.depositUsdc) > 0)) errors.depositUsdc = 'Deposit must be greater than 0 USDC.'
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
      await onCreate(form)
    } catch {
      setSubmitError('The event could not be created. Please try again.')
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

        <Field label="Venue" htmlFor="venue" error={errors.venue}>
          <input id="venue" name="venue" value={form.venue} onChange={updateField} className={inputClass} placeholder="e.g. Engineering Hall, Room 204" />
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Seat capacity" htmlFor="capacity" error={errors.capacity}>
            <input id="capacity" name="capacity" type="number" min="1" value={form.capacity} onChange={updateField} className={inputClass} />
          </Field>
          <Field label="Deposit per seat (USDC)" htmlFor="depositUsdc" error={errors.depositUsdc}>
            <input id="depositUsdc" name="depositUsdc" type="number" min="1" step="1" value={form.depositUsdc} onChange={updateField} className={inputClass} />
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
            {isSubmitting ? 'Creating event...' : 'Publish event'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
