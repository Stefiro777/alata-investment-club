'use client'

import { useState } from 'react'
import { pillClass } from '@/app/components/member/ui'
import type { Slot } from '@/lib/alumni-chat'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** A month grid of the days with free slots, then the times of the chosen day. */
export default function BookingCalendar({ slots, value, onChange }: { slots: Slot[]; value: Slot | null; onChange: (s: Slot | null) => void }) {
  const months = [...new Set(slots.map(s => s.date.slice(0, 7)))]
  const [index, setIndex] = useState(0)
  const [day, setDay] = useState<string | null>(null)
  const month = months[Math.min(index, months.length - 1)]
  const [y, m] = month.split('-').map(Number)
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const free = new Set(slots.map(s => s.date))
  const arrow = 'px-3 text-[20px] disabled:opacity-25'

  return (
    <div className="mt-5 max-w-[420px]">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" disabled={index === 0} onClick={() => setIndex(index - 1)} className={arrow}>‹</button>
        <span className="rd-italic text-[24px]">{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</span>
        <button type="button" aria-label="Next month" disabled={index >= months.length - 1} onClick={() => setIndex(index + 1)} className={arrow}>›</button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map(w => <span key={w} className="rd-eyebrow text-[9px] text-earth-500">{w}</span>)}
        {Array.from({ length: offset }, (_, i) => <span key={`pad-${i}`} />)}
        {Array.from({ length }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`
          return (
            <button
              key={date}
              type="button"
              disabled={!free.has(date)}
              aria-pressed={day === date}
              onClick={() => { setDay(date); onChange(null) }}
              className={`aspect-square rounded-full text-[13px] ${day === date ? 'bg-club text-ivory' : free.has(date) ? 'border border-club text-club' : 'text-night/30'}`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      {day && free.has(day) && (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Times, Italian time">
          {slots.filter(s => s.date === day).map(s => (
            <button key={s.startsAt} type="button" aria-pressed={value?.startsAt === s.startsAt} onClick={() => onChange(s)} className={pillClass({ active: value?.startsAt === s.startsAt, size: 'sm' })}>
              {s.time}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
