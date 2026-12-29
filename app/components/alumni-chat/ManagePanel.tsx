'use client'

import { useCallback, useEffect, useState } from 'react'
import { SectionHeading, pillClass } from '@/app/components/member/ui'
import { formatCall, type AvailabilityRow } from '@/lib/alumni-chat'
import CancelButton from './CancelButton'

type Data = {
  name: string
  board: boolean
  profile: { visible: boolean; meeting_link: string | null; company: string | null; position: string | null } | null
  availability: (AvailabilityRow & { id: string })[]
  bookings: { id: string; startsAt: string; context: string; cancelled: boolean; member: string; email: string | null; documents: { id: string; name: string }[] }[]
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const TIMES = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`)

/** One alumnus' link, availability and calls: their own page, and the Board's view of them. */
export default function ManagePanel({ alumnus }: { alumnus?: string }) {
  const url = `/api/alumni-chat/manage${alumnus ? `?alumnus=${encodeURIComponent(alumnus)}` : ''}`
  const [data, setData] = useState<Data | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [form, setForm] = useState({ meeting_link: '', company: '', position: '' })
  const [slot, setSlot] = useState({ type: 'weekly', day_of_week: '1', date: '', start_time: '18:00', end_time: '19:00' })

  const load = useCallback(async () => {
    try {
      const res = await fetch(url, { cache: 'no-store' })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error)
      setData(j)
      setForm({ meeting_link: j.profile?.meeting_link ?? '', company: j.profile?.company ?? '', position: j.profile?.position ?? '' })
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not load.')
    }
  }, [url])
  useEffect(() => { load() }, [load])

  async function send(method: string, body?: unknown, query = '') {
    setMessage(null)
    const target = query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url
    const res = await fetch(target, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) { setMessage(j.error ?? 'Could not save.'); return }
    setMessage('Saved.')
    await load()
  }

  if (!data) return <p role="alert" className="mt-9 text-[13px] text-earth-600">{message ?? 'Loading…'}</p>

  const input = (key: keyof typeof form, label: string) => (
    <label className="block">
      <span className="rd-eyebrow block text-[10px] text-earth-500">{label}</span>
      <input value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} className="rd-field w-full" />
    </label>
  )
  const select = 'rd-field mt-0 w-auto py-1 text-[14px]'

  return (
    <>
      {message && <p role="status" className="mt-5 text-[13px]">{message}</p>}
      {!data.profile?.meeting_link && <p className="mt-5 text-[13px] text-[#8a2a1d]">No call link yet: nobody can book until there is one.</p>}
      <p className="mt-2 text-[13px] text-earth-600">
        {data.profile?.visible ? 'Visible to members.' : `Not visible to members${data.board ? '.' : ' yet: the Board switches it on.'}`}
        {data.board && (
          <button type="button" onClick={() => send('PATCH', { visible: !data.profile?.visible })} className={`${pillClass({ size: 'sm' })} ml-3`}>
            {data.profile?.visible ? 'Hide' : 'Make visible'}
          </button>
        )}
      </p>

      <form onSubmit={e => { e.preventDefault(); send('PATCH', form) }} className="mt-6 max-w-[560px] space-y-5">
        {input('meeting_link', 'Call link (https://…)')}
        {input('position', 'Position')}
        {input('company', 'Company')}
        <button type="submit" className={pillClass({ active: true })}>Save</button>
      </form>

      <section className="mt-10">
        <SectionHeading flush title="Availability" meta="One-hour slots · Italian time" />
        <ul className="border-t border-night/20">
          {data.availability.length === 0 && <li className="py-4 text-[13px] text-earth-600">No times yet.</li>}
          {data.availability.map(a => (
            <li key={a.id} className="flex items-center justify-between gap-3 border-b border-night/20 py-3 text-[14px]">
              <span>{a.type === 'weekly' ? `Every ${DAYS[a.day_of_week!]}` : a.date}, {a.start_time.slice(0, 5)} to {a.end_time.slice(0, 5)}</span>
              <button type="button" onClick={() => send('DELETE', undefined, `id=${a.id}`)} className="text-[13px] underline underline-offset-4">Remove</button>
            </li>
          ))}
        </ul>
        <form onSubmit={e => { e.preventDefault(); send('POST', slot) }} className="mt-4 flex flex-wrap items-center gap-3">
          <select aria-label="Repeat" value={slot.type} onChange={e => setSlot(s => ({ ...s, type: e.target.value }))} className={select}>
            <option value="weekly">Every week</option>
            <option value="once">One date</option>
          </select>
          {slot.type === 'weekly' ? (
            <select aria-label="Day" value={slot.day_of_week} onChange={e => setSlot(s => ({ ...s, day_of_week: e.target.value }))} className={select}>
              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          ) : (
            <input aria-label="Date" type="date" required value={slot.date} onChange={e => setSlot(s => ({ ...s, date: e.target.value }))} className={select} />
          )}
          {(['start_time', 'end_time'] as const).map(key => (
            <select key={key} aria-label={key === 'start_time' ? 'From' : 'To'} value={slot[key]} onChange={e => setSlot(s => ({ ...s, [key]: e.target.value }))} className={select}>
              {TIMES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          ))}
          <button type="submit" className={pillClass({ size: 'sm' })}>Add</button>
        </form>
      </section>

      <section className="mt-10">
        <SectionHeading flush title="Booked calls" meta={data.bookings.length} />
        <ul className="border-t border-night/20">
          {data.bookings.length === 0 && <li className="py-4 text-[13px] text-earth-600">None yet.</li>}
          {data.bookings.map(b => (
            <li key={b.id} className="border-b border-night/20 py-3">
              <p className="font-serif text-[21px] font-medium">{b.member}</p>
              <p className="text-[13px] text-earth-600">{formatCall(b.startsAt)}{b.email && ` · ${b.email}`}{b.cancelled && ' · Cancelled'}</p>
              {!b.cancelled && <CancelButton id={b.id} startsAt={b.startsAt} onDone={async err => { await load(); setMessage(err ?? 'Call cancelled.') }} />}
              <p className="mt-1 whitespace-pre-wrap text-[13px]">{b.context}</p>
              {b.documents.map(d => (
                <a key={d.id} href={`/api/alumni-chat/documents/${d.id}`} className="mr-4 text-[13px] text-club underline underline-offset-4">{d.name}</a>
              ))}
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
