'use client'

import { useCallback, useEffect, useState } from 'react'
import { PageTitle, SectionHeading, pillClass } from '@/app/components/member/ui'
import { createClient } from '@/lib/supabase'
import { CONTEXT_MAX, DOCUMENTS_BUCKET, FILE_TYPES, MAX_FILES, MONTHLY_LIMIT, NOTICE_HOURS, contentTypeOf, fileError, formatCall, type Slot } from '@/lib/alumni-chat'
import BookingCalendar from './BookingCalendar'
import CancelButton from '@/app/components/alumni-chat/CancelButton'

type Alumnus = {
  id: string; name: string; photo: string | null; linkedin: string | null; course: string | null
  company: string | null; position: string | null; bookable: boolean
}
type Booking = { id: string; startsAt: string; link: string; alumnus: string; cancelled: boolean }
type Data = { alumni: Alumnus[]; bookings: Booking[]; window: { open: boolean; closesAt: string | null; opensAt: string }; bookedThisMonth: boolean }

/** Each file goes straight to storage with a one-time URL from the server. */
async function upload(files: File[]) {
  const done: { path: string; name: string }[] = []
  for (const file of files) {
    const res = await fetch('/api/alumni-chat/uploads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: file.name, size: file.size }),
    })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(j.error ?? 'A document could not be uploaded.')
    const { error } = await createClient().storage.from(DOCUMENTS_BUCKET)
      .uploadToSignedUrl(j.path, j.token, file, { contentType: contentTypeOf(file.name) })
    if (error) throw new Error(`${file.name} could not be uploaded.`)
    done.push({ path: j.path, name: file.name })
  }
  return done
}

const initials = (name: string) => name.split(' ').map(w => w[0]).slice(0, 2).join('')

export default function AlumniChatPage() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Alumnus | null>(null)
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)
  const [context, setContext] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(() => {
    fetch('/api/alumni-chat', { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setData(j) })
      .catch(e => setError(e.message || 'Could not load Alumni Chat.'))
  }, [])
  useEffect(load, [load])

  function loadSlots(id: string) {
    setSlots(null)
    setSlot(null)
    fetch(`/api/alumni-chat/slots?alumnus=${encodeURIComponent(id)}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(j => setSlots(j.slots ?? []))
      .catch(() => setSlots([]))
  }

  function choose(a: Alumnus) {
    setSelected(a)
    setMessage(null)
    if (a.bookable && data?.window.open && !data.bookedThisMonth) loadSlots(a.id)
  }

  async function book(e: React.FormEvent) {
    e.preventDefault()
    if (!selected || !slot) return
    setBusy(true)
    setMessage(null)
    try {
      const problem = files.length > MAX_FILES ? `Attach up to ${MAX_FILES} documents.` : files.map(fileError).find(Boolean)
      if (problem) throw new Error(problem)
      const documents = await upload(files)
      const res = await fetch('/api/alumni-chat/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alumnus: selected.id, startsAt: slot.startsAt, context, documents }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? 'The call could not be booked.')
      setMessage(`Booked with ${selected.name}, ${formatCall(slot.startsAt)} (Italian time). The call link is under Your calls and in your email.`)
      setContext('')
      setFiles([])
      load()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'The call could not be booked.')
    } finally {
      loadSlots(selected.id)
      setBusy(false)
    }
  }

  return (
    <>
      <PageTitle title={<>Alumni <em>Chat</em></>} sub={`One hour with someone who has been where you want to go. Free, ${MONTHLY_LIMIT} call a month: booking opens on the 1st for 48 hours, for that month, at least ${NOTICE_HOURS} hours ahead.`} />
      {error && <p role="alert" className="mt-9 text-[14px]">{error}</p>}
      {!data ? (!error && <p className="mt-9 text-[13px] text-earth-600">Loading…</p>) : (
        <>
          <p role="status" className="mt-8 border-y border-night/20 py-3 text-[14px]">
            {data.bookedThisMonth ? `You have booked your call for this month. Booking opens again on ${formatCall(data.window.opensAt)} (Italian time).`
              : data.window.open ? `Booking is open until ${formatCall(data.window.closesAt!)} (Italian time).`
              : `Booking is closed. It opens again on ${formatCall(data.window.opensAt)} (Italian time).`}
          </p>
          {data.bookings.length > 0 && (
            <section className="mt-10">
              <SectionHeading flush title="Your calls" meta={data.bookings.length} />
              <ul className="border-t border-night/20">
                {data.bookings.map(b => (
                  <li key={b.id} className="flex flex-wrap items-baseline justify-between gap-3 border-b border-night/20 py-3">
                    <span>
                      <span className="font-serif text-[21px] font-medium">{b.alumnus}</span>
                      <span className="block text-[13px] text-earth-600">{formatCall(b.startsAt)} (Italian time)</span>
                    </span>
                    {b.cancelled ? <span className="rd-eyebrow text-[10px] text-earth-500">Cancelled</span> : (
                      <span className="flex items-baseline gap-5">
                        <CancelButton id={b.id} startsAt={b.startsAt} onDone={err => { setMessage(null); setError(err); load(); if (selected?.bookable) loadSlots(selected.id) }} />
                        <a href={b.link} target="_blank" rel="noopener noreferrer" className="rd-italic text-[22px] text-club hover:underline underline-offset-[0.18em]">Join the call</a>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-10">
            <SectionHeading flush title="Alumni" meta={data.alumni.length} />
            {data.alumni.length === 0 ? <p className="border-t border-night/20 py-5 text-[13px] text-earth-600">No alumni are available yet.</p> : (
              <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
                {data.alumni.map(a => (
                  <li key={a.id}>
                    <button type="button" onClick={() => choose(a)} aria-pressed={selected?.id === a.id} className="block w-full text-left">
                      <span className={`flex aspect-[4/5] items-center justify-center overflow-hidden bg-moss text-ivory ${selected?.id === a.id ? 'outline outline-2 outline-offset-2 outline-club' : ''}`}>
                        {a.photo
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={a.photo} alt="" className="h-full w-full object-cover" />
                          : <span className="font-serif text-[44px]">{initials(a.name)}</span>}
                      </span>
                      <span className="mt-2 block font-serif text-[21px] font-medium leading-tight">{a.name}</span>
                      <span className="block text-[12px] text-earth-600">{[a.position, a.company].filter(Boolean).join(', ') || a.course}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {selected && (
            <section className="mt-10">
              <SectionHeading title={selected.name} meta={selected.bookable ? 'One hour' : 'Not bookable yet'} />
              <div className="border-t border-night/20 pt-4 text-[13px] text-earth-600">
                {[selected.position, selected.company, selected.course].filter(Boolean).join(' · ')}
                {selected.linkedin && <a href={selected.linkedin} target="_blank" rel="noopener noreferrer" className="ml-3 text-club underline underline-offset-4">LinkedIn</a>}
              </div>
              {selected.bookable && data.window.open && !data.bookedThisMonth && (slots === null ? <p className="mt-4 text-[13px] text-earth-600">Loading times…</p>
                : slots.length === 0 ? <p className="mt-4 text-[13px] text-earth-600">No free times left this month.</p>
                : <BookingCalendar key={selected.id} slots={slots} value={slot} onChange={setSlot} />)}
              {slot && data.window.open && !data.bookedThisMonth && (
                <form onSubmit={book} className="mt-6 max-w-[560px] space-y-5">
                  <p className="text-[14px]">{formatCall(slot.startsAt)} (Italian time)</p>
                  <label className="block">
                    <span className="rd-eyebrow block text-[10px] text-earth-500">What is the call about?</span>
                    <textarea required maxLength={CONTEXT_MAX} value={context} onChange={e => setContext(e.target.value)} className="rd-field w-full" />
                  </label>
                  <label className="block">
                    <span className="rd-eyebrow block text-[10px] text-earth-500">Documents (optional, up to {MAX_FILES}, 10 MB each)</span>
                    <input type="file" multiple accept={Object.keys(FILE_TYPES).map(e => `.${e}`).join(',')} onChange={e => setFiles([...(e.target.files ?? [])])} className="mt-2 block w-full text-[13px]" />
                  </label>
                  <button type="submit" disabled={busy} className={pillClass({ active: true })}>{busy ? 'Booking…' : 'Book the call'}</button>
                  <p className="text-[12px] text-earth-600">Your name, course, email and LinkedIn are sent to the alumnus. You can cancel from this page until the call starts.</p>
                </form>
              )}
              {message && <p role="status" className="mt-4 text-[14px]">{message}</p>}
            </section>
          )}
        </>
      )}
    </>
  )
}
