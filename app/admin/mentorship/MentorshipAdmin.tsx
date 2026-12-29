'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Section, Pill } from '@/app/components/member/ui'
import { formatEuro } from '@/lib/mentorship'

type Mentor = { id: string; full_name: string; role_title: string | null; company: string | null; linkedin_url: string | null; photo_path: string | null; photo_url: string | null; active: boolean; display_order: number }
type Application = { id: string; goal: string; interest_area: string; target_role: string; fee_cents: number; status: 'pending' | 'approved' | 'rejected'; payment_status: string; created_at: string; member: { full_name: string; email: string } | null }
type Data = { mentors: Mentor[]; applications: Application[]; price_cents: number }
type Draft = { id?: string; full_name: string; role_title: string; company: string; linkedin_url: string; photo_path: string | null; active: boolean; display_order: number }

const NEW: Draft = { full_name: '', role_title: '', company: '', linkedin_url: '', photo_path: null, active: true, display_order: 0 }
const API = '/api/admin/mentorship'

export default function MentorshipAdmin() {
  const [data, setData] = useState<Data | null>(null)
  const [draft, setDraft] = useState<Draft>(NEW)
  const [price, setPrice] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch(API)
    const json = await res.json().catch(() => ({ error: 'Could not load.' }))
    if (!res.ok) { setMessage(json.error); return }
    setData(json)
    setPrice(String(json.price_cents / 100))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  /** Runs a change, shows its error, then reloads. Returns true when it worked. */
  async function call(method: string, body?: unknown, url = API) {
    setBusy(true)
    setMessage(null)
    const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) setMessage(json.error ?? 'Could not save.')
    await load()
    setBusy(false)
    return res.ok
  }

  async function upload(file: File) {
    setBusy(true)
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch(`${API}/photo`, { method: 'POST', body: fd })
    const json = await res.json().catch(() => ({}))
    if (res.ok) setDraft(d => ({ ...d, photo_path: json.path }))
    else setMessage(json.error ?? 'Upload failed.')
    setBusy(false)
  }

  async function saveMentor(e: FormEvent) {
    e.preventDefault()
    if (await call(draft.id ? 'PUT' : 'POST', draft)) setDraft(NEW)
  }

  function decide(a: Application, status: 'approved' | 'rejected') {
    if (confirm(`${status === 'approved' ? 'Approve' : 'Reject'} the request of ${a.member?.full_name}? They receive an email.`)) call('PATCH', { id: a.id, status })
  }

  if (!data) return <p className="py-8 text-[13px] text-earth-600">{message ?? 'Loading…'}</p>

  const input = (key: 'full_name' | 'role_title' | 'company' | 'linkedin_url', label: string) => (
    <label className="block text-[12px] text-earth-700">
      {label}
      <input required={key === 'full_name'} value={draft[key]} onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))} className="rd-field" />
    </label>
  )

  return (
    <>
      {message && <p role="alert" className="mb-4 text-[13px] text-[#8a2a1d]">{message}</p>}

      <Section title="Requests" meta={`${data.applications.filter(a => a.status === 'pending').length} waiting`} flush>
        {data.applications.length === 0 && <p className="border-t border-night/20 py-6 text-[13px] text-earth-600">No requests yet.</p>}
        {data.applications.map(a => (
          <div key={a.id} className="border-b border-night/20 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="font-serif text-[22px] font-medium leading-[1.1]">{a.member?.full_name ?? '—'}</div>
              <div className="text-[12px] text-earth-600">{a.fee_cents ? formatEuro(a.fee_cents) : 'Free'} · {a.status}{a.payment_status === 'due' ? ' · to be paid' : a.payment_status === 'paid' ? ' · paid' : ''}</div>
            </div>
            <div className="mt-1 text-[12px] text-earth-600">{a.member?.email} · {a.interest_area} · {a.target_role}</div>
            <p className="mt-2 whitespace-pre-line text-[13px] leading-[1.6]">{a.goal}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {a.status === 'pending' && <>
                <Pill onClick={() => decide(a, 'approved')} disabled={busy} solid>Approve</Pill>
                <Pill onClick={() => decide(a, 'rejected')} disabled={busy}>Reject</Pill>
              </>}
              {a.payment_status === 'due' && <Pill onClick={() => { if (confirm('Mark as paid?')) call('PATCH', { id: a.id, paid: true }) }} disabled={busy}>Mark as paid</Pill>}
            </div>
          </div>
        ))}
      </Section>

      <Section title="Price" meta="Non-operating members">
        <form onSubmit={e => { e.preventDefault(); call('PATCH', { price_cents: Math.round(Number(price) * 100) }) }} className="flex flex-wrap items-end gap-4 border-t border-night/20 pt-4">
          <label className="block w-40 text-[12px] text-earth-700">
            Euro
            <input required type="number" min={0} step="0.01" value={price} onChange={e => setPrice(e.target.value)} className="rd-field" />
          </label>
          <Pill type="submit" disabled={busy}>Save price</Pill>
        </form>
        <p className="mt-2 text-[12px] text-earth-600">Requests already sent keep the price they were sent with.</p>
      </Section>

      <Section title="Mentors" meta={data.mentors.length}>
        {data.mentors.map(m => (
          <div key={m.id} className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-4 border-b border-night/20 py-3">
            <div className="h-12 w-12 overflow-hidden rounded-full bg-night/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {m.photo_url && <img src={m.photo_url} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="min-w-0">
              <div className="font-serif text-[20px] font-medium leading-[1.1]">{m.full_name}{m.active ? '' : ' (hidden)'}</div>
              <div className="truncate text-[12px] text-earth-600">{[m.role_title, m.company].filter(Boolean).join(' · ')}</div>
            </div>
            <div className="flex gap-3 text-[12px]">
              <button type="button" className="underline underline-offset-4" onClick={() => setDraft({ id: m.id, full_name: m.full_name, role_title: m.role_title ?? '', company: m.company ?? '', linkedin_url: m.linkedin_url ?? '', photo_path: m.photo_path, active: m.active, display_order: m.display_order })}>Edit</button>
              <button type="button" className="underline underline-offset-4" onClick={() => { if (confirm(`Delete ${m.full_name}?`)) call('DELETE', undefined, `${API}?id=${m.id}`) }}>Delete</button>
            </div>
          </div>
        ))}

        <form onSubmit={saveMentor} className="mt-8 grid max-w-[640px] gap-x-8 gap-y-4 sm:grid-cols-2">
          <h3 className="rd-italic text-[26px] sm:col-span-2">{draft.id ? 'Edit mentor' : 'New mentor'}</h3>
          {input('full_name', 'Name')}
          {input('role_title', 'Role')}
          {input('company', 'Company')}
          {input('linkedin_url', 'LinkedIn (full link)')}
          <label className="block text-[12px] text-earth-700">
            Photo (JPG, PNG, WebP, up to 4 MB)
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { const f = e.target.files?.[0]; if (f) upload(f) }} className="mt-2 block text-[12px]" />
            {draft.photo_path && <span className="mt-1 block">Photo attached.</span>}
          </label>
          <label className="block text-[12px] text-earth-700">
            Order
            <input type="number" value={draft.display_order} onChange={e => setDraft(d => ({ ...d, display_order: Math.trunc(Number(e.target.value)) }))} className="rd-field" />
          </label>
          <label className="flex items-center gap-2 text-[13px] sm:col-span-2">
            <input type="checkbox" checked={draft.active} onChange={e => setDraft(d => ({ ...d, active: e.target.checked }))} className="accent-[#1a4a3a]" />
            Visible to members
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <Pill type="submit" solid disabled={busy}>Save mentor</Pill>
            {draft.id && <Pill onClick={() => setDraft(NEW)}>Cancel</Pill>}
          </div>
        </form>
      </Section>
    </>
  )
}
