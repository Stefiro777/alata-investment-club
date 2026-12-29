'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { PageTitle, Section, Pill } from '@/app/components/member/ui'
import { formatEuro } from '@/lib/mentorship'

type Mentor = { id: string; full_name: string; role_title: string | null; company: string | null; linkedin_url: string | null; photo_url: string | null }
type Application = { id: string; goal: string; interest_area: string; target_role: string; fee_cents: number; status: 'pending' | 'approved' | 'rejected'; payment_status: string; created_at: string }
type Data = { mentors: Mentor[]; applications: Application[]; fee_cents: number }

const STATUS = { pending: 'Waiting for the Board', approved: 'Approved', rejected: 'Not accepted' }
const EMPTY = { goal: '', interest_area: '', target_role: '' }

export default function MentorshipPage() {
  const [data, setData] = useState<Data | null>(null)
  const [blocked, setBlocked] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/mentorship')
      const json = await res.json()
      if (res.ok) setData(json)
      else setBlocked(json.error)
    } catch {
      setBlocked('Could not load Mentorship. Please reload the page.')
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/mentorship', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) setError(json.error ?? 'Something went wrong. Please try again.')
      else { setForm(EMPTY); await load() }
    } catch {
      setError('Network error. Please try again.')
    }
    setBusy(false)
  }

  const title = <PageTitle title="Mentorship" sub="Learn from people who already do the job you want to know." />
  if (blocked) return <>{title}<p className="mt-10 text-[15px] text-earth-700">{blocked}</p></>
  if (!data) return <>{title}<p className="mt-10 text-[13px] text-earth-600">Loading…</p></>

  const pending = data.applications.some(a => a.status === 'pending')
  const fields = [
    { key: 'goal', label: 'Your goal', rows: 3, max: 2000 },
    { key: 'interest_area', label: 'Area of interest', rows: 1, max: 200 },
    { key: 'target_role', label: 'Role you would like to get to know', rows: 1, max: 200 },
  ] as const

  return (
    <>
      {title}

      <Section title="Mentors" meta={data.mentors.length}>
        {data.mentors.length === 0 ? <p className="border-t border-night/20 py-6 text-[13px] text-earth-600">The first mentors will appear here soon.</p> : (
          <ul className="grid gap-x-8 gap-y-8 border-t border-night/20 pt-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.mentors.map(m => (
              <li key={m.id}>
                <div className="aspect-[4/5] overflow-hidden bg-night/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {m.photo_url && <img src={m.photo_url} alt={m.full_name} className="h-full w-full object-cover" />}
                </div>
                <div className="mt-3 font-serif text-[24px] font-medium leading-[1.1]">{m.full_name}</div>
                <div className="mt-1 text-[12px] leading-[1.5] text-earth-600">{[m.role_title, m.company].filter(Boolean).join(' · ')}</div>
                {m.linkedin_url && <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[12px] underline underline-offset-4">LinkedIn</a>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {data.applications.length > 0 && (
        <Section title="Your requests">
          {data.applications.map(a => (
            <div key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-night/20 py-3.5">
              <div className="min-w-0">
                <div className="font-serif text-[22px] font-medium leading-[1.1]">{a.target_role}</div>
                <div className="mt-[3px] text-[12px] text-earth-600">
                  {[a.interest_area, a.fee_cents ? `${formatEuro(a.fee_cents)}${a.payment_status === 'paid' ? ', paid' : ''}` : 'Free'].join(' · ')}
                </div>
              </div>
              <Pill solid={a.status === 'approved'}>{STATUS[a.status]}</Pill>
            </div>
          ))}
        </Section>
      )}

      <Section title="Apply" meta={data.fee_cents ? formatEuro(data.fee_cents) : 'Free for you'}>
        {pending ? <p className="border-t border-night/20 py-6 text-[13px] text-earth-600">The Board is reading your request. You will receive an email with the answer.</p> : (
          <form onSubmit={submit} className="max-w-[640px] space-y-5 border-t border-night/20 pt-5">
            <p className="text-[13px] leading-[1.7] text-earth-700">
              {data.fee_cents
                ? `The fee is ${formatEuro(data.fee_cents)}. You pay nothing now: only if the Board approves your request, and we will tell you how.`
                : 'As an operating member you apply for free.'}
            </p>
            {fields.map(f => (
              <label key={f.key} className="block text-[12px] text-earth-700">
                {f.label}
                {f.rows > 1
                  ? <textarea required rows={f.rows} maxLength={f.max} value={form[f.key]} onChange={e => setForm(v => ({ ...v, [f.key]: e.target.value }))} className="rd-field" />
                  : <input required maxLength={f.max} value={form[f.key]} onChange={e => setForm(v => ({ ...v, [f.key]: e.target.value }))} className="rd-field" />}
              </label>
            ))}
            {error && <p role="alert" className="text-[13px] text-[#8a2a1d]">{error}</p>}
            <Pill type="submit" solid disabled={busy}>{busy ? 'Sending…' : 'Send request'}</Pill>
          </form>
        )}
      </Section>
    </>
  )
}
