'use client'

import { useEffect, useState } from 'react'
import { PageTitle, SectionHeading } from '@/app/components/member/ui'
import { roleLabel } from '@/lib/roles'

type Member = { id: string; full_name: string; role: string; joined_on: string | null }
type Download = { id: string; full_name: string; kind: string; programme: string; institution: string; city: string | null; issued_at: string; joined_month: string | null; account_joined_on: string | null }
type Data = { members: Member[]; downloads: Download[]; setupError: string | null }

const monthYear = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export default function LettersClient() {
  const [data, setData] = useState<Data | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/admin/confirmation-letters', { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setData(j) })
      .catch(err => setMessage(err.message || 'Could not load.'))
  }, [])

  async function save(member: Member, joined_on: string) {
    if (joined_on === (member.joined_on ?? '')) return
    setMessage(null)
    const res = await fetch('/api/admin/confirmation-letters', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: member.id, joined_on: joined_on || null }),
    })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) { setMessage(j.error ?? 'Could not save.'); return }
    setData(d => d && { ...d, members: d.members.map(m => m.id === member.id ? { ...m, joined_on: joined_on || null } : m) })
    setMessage(`Saved for ${member.full_name}.`)
  }

  return (
    <>
      <PageTitle title={<>Membership <em>letters</em></>} sub="Who downloaded a Confirmation of Membership. Each member types when they joined; compare it with the date on the account." />
      {message && <p role="status" className="mt-6 text-[13px]">{message}</p>}
      {!data ? (!message && <p className="mt-9 text-[13px] text-earth-600">Loading…</p>) : (
        <>
          {data.setupError && <p role="alert" className="mt-6 text-[13px] text-[#8a2a1d]">The download record is not set up yet: run the SQL for the letters.</p>}

          <section className="mt-10">
            <SectionHeading flush title="Downloads" meta={data.downloads.length} />
            <div className="border-t border-night/20">
              {data.downloads.length === 0 ? <p className="py-5 text-[13px] text-earth-600">None yet.</p> : data.downloads.map(d => (
                <div key={d.id} className="border-b border-night/20 py-3">
                  <p className="font-serif text-[21px] font-medium">{d.full_name}</p>
                  <p className="text-[13px] text-earth-600">
                    {new Date(d.issued_at).toLocaleString('en-GB', { timeZone: 'Europe/Rome', dateStyle: 'medium', timeStyle: 'short' })}
                    {' · '}{d.kind === 'study' ? 'Study' : 'Work'}{' · '}{[d.programme, d.institution, d.city].filter(Boolean).join(', ')}
                  </p>
                  {d.joined_month && (
                    <p className="text-[13px]">
                      Member since, as entered: {monthYear(d.joined_month)}
                      <span className="text-earth-600">{d.account_joined_on ? ` · on the account: ${monthYear(d.account_joined_on)}` : ' · no date on the account'}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section>
            <SectionHeading title="Dates on the account" meta={`${data.members.filter(m => m.joined_on).length} of ${data.members.length}`} />
            <div className="border-t border-night/20">
              {data.members.map(m => (
                <label key={m.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-night/20 py-3">
                  <span className="text-[14px]">{m.full_name} <span className="text-earth-500">· {roleLabel(m.role)}</span></span>
                  <input type="date" min="2023-01-01" defaultValue={m.joined_on ?? ''} onBlur={e => save(m, e.target.value)} className="rd-field mt-0 w-auto py-1 text-[14px]" />
                </label>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  )
}
