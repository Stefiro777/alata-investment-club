'use client'

import { useCallback, useEffect, useState } from 'react'
import { PageTitle, SectionHeading, pillClass } from '@/app/components/member/ui'
import ManagePanel from '@/app/components/alumni-chat/ManagePanel'
import { formatCall } from '@/lib/alumni-chat'
import CancelButton from '@/app/components/alumni-chat/CancelButton'

type Alumnus = { id: string; name: string; visible: boolean; hasLink: boolean }
type Booking = { id: string; startsAt: string; context: string; mailSent: boolean; cancelled: boolean; alumnus: string; member: string }

export default function AlumniChatClient() {
  const [data, setData] = useState<{ alumni: Alumnus[]; bookings: Booking[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  const load = useCallback(() => {
    fetch('/api/admin/alumni-chat', { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setData(j) })
      .catch(e => setError(e.message || 'Could not load.'))
  }, [])
  useEffect(load, [load])

  async function toggle(a: Alumnus) {
    setError(null)
    const res = await fetch(`/api/alumni-chat/manage?alumnus=${a.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visible: !a.visible }),
    })
    if (!res.ok) { setError('Could not save.'); return }
    load()
  }

  return (
    <>
      <PageTitle title={<>Alumni <em>Chat</em></>} sub="Who members can see, when each alumnus is free and the calls booked." />
      {error && <p role="alert" className="mt-6 text-[13px] text-[#8a2a1d]">{error}</p>}
      {!data ? (!error && <p className="mt-9 text-[13px] text-earth-600">Loading…</p>) : (
        <>
          <section className="mt-10">
            <SectionHeading flush title="Alumni" meta={`${data.alumni.filter(a => a.visible).length} of ${data.alumni.length} visible`} />
            <ul className="border-t border-night/20">
              {data.alumni.map(a => (
                <li key={a.id} className="border-b border-night/20 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[14px]">{a.name}{!a.hasLink && <span className="text-earth-500"> · no call link</span>}</span>
                    <span className="flex gap-2">
                      <button type="button" onClick={() => toggle(a)} aria-pressed={a.visible} className={pillClass({ active: a.visible, size: 'sm' })}>{a.visible ? 'Visible' : 'Hidden'}</button>
                      <button type="button" onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={open === a.id} className={pillClass({ size: 'sm' })}>{open === a.id ? 'Close' : 'Manage'}</button>
                    </span>
                  </div>
                  {open === a.id && <div className="mb-4 mt-2 border-l-2 border-club pl-5"><ManagePanel alumnus={a.id} /></div>}
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-10">
            <SectionHeading flush title="Bookings" meta={data.bookings.length} />
            <ul className="border-t border-night/20">
              {data.bookings.length === 0 && <li className="py-4 text-[13px] text-earth-600">None yet.</li>}
              {data.bookings.map(b => (
                <li key={b.id} className="border-b border-night/20 py-3">
                  <p className="font-serif text-[21px] font-medium">{b.member} with {b.alumnus}</p>
                  <p className="text-[13px] text-earth-600">{formatCall(b.startsAt)}{!b.mailSent && ' · mail to the alumnus not sent'}{b.cancelled && ' · Cancelled'}</p>
                  {!b.cancelled && <CancelButton id={b.id} startsAt={b.startsAt} onDone={err => { setError(err); load() }} />}
                  <p className="mt-1 whitespace-pre-wrap text-[13px]">{b.context}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  )
}
