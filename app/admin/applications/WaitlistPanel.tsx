'use client'

import { useEffect, useState } from 'react'
import { SectionHeading } from '@/app/components/member/ui'

type Entry = { id: string; name: string; email: string; phone: string | null; degree_programme: string | null; motivation: string | null; created_at: string }
type Opening = { opened_at: string; sends: Record<string, number> | null } | null

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

/** Waiting list of the applications, under the applications themselves (BoD and Management). */
export default function WaitlistPanel() {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [opening, setOpening] = useState<Opening>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/admin/waitlist')
      .then(async r => {
        const j = await r.json()
        if (!r.ok) throw new Error(j.error)
        setEntries(j.data)
        setOpening(j.opening)
      })
      .catch(e => { setError(e.message || 'Could not load the waiting list.'); setEntries([]) })
  }, [])

  async function remove(entry: Entry) {
    if (!confirm(`Delete ${entry.email} from the waiting list?`)) return
    const res = await fetch(`/api/admin/waitlist?id=${entry.id}`, { method: 'DELETE' })
    if (res.ok) setEntries(prev => (prev ?? []).filter(e => e.id !== entry.id))
    else setError('Could not delete.')
  }

  const sends = opening?.sends
  return (
    <section className="mt-12">
      <SectionHeading title="Waiting list" meta={entries?.length ?? 0} />
      {opening && (
        <p className="mb-3 text-[12px] text-earth-600">
          Last opening {fmt(opening.opened_at)}: {sends && Object.keys(sends).length ? Object.entries(sends).map(([k, v]) => `${v} ${k}`).join(', ') : 'nobody to notify'}.
        </p>
      )}
      {error && <p role="alert" className="mb-3 text-[13px] text-[#8a2a1d]">{error}</p>}
      <div className="border-t border-night/20">
        {entries === null ? <p className="py-6 text-[13px] text-earth-600">Loading…</p>
          : entries.length === 0 ? <p className="py-6 text-[13px] text-earth-600">Nobody is waiting.</p>
          : entries.map(e => (
            <div key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-night/20 py-3">
              <span className="min-w-0">
                <span className="block font-serif text-[20px] font-medium leading-[1.1]">{e.name}</span>
                <span className="mt-1 block truncate text-[12px] text-earth-600">{[e.email, e.phone, fmt(e.created_at)].filter(Boolean).join(' · ')}</span>
                {e.degree_programme && <span className="mt-2 block text-[13px] text-earth-700">{e.degree_programme}</span>}
                {e.motivation && <span className="mt-1 block whitespace-pre-line text-[13px] text-earth-700">{e.motivation}</span>}
              </span>
              <button type="button" onClick={() => remove(e)} className="text-[12px] underline underline-offset-4">Delete</button>
            </div>
          ))}
      </div>
    </section>
  )
}
