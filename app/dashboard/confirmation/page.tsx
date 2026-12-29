'use client'

import { useEffect, useState } from 'react'
import { PageTitle, SegmentedPills, pillClass } from '@/app/components/member/ui'
import { FIRST_JOIN_YEAR, LIMITS } from '@/lib/confirmation-letter'

type Status = { name?: string; missing?: string[]; error?: string }

const EMPTY = { programme: '', institution: '', city: '' }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Confirmation of Membership: the member types where it goes, the rest comes from the account. */
export default function ConfirmationPage() {
  const [status, setStatus] = useState<Status | null>(null)
  const [kind, setKind] = useState<'study' | 'work'>('study')
  const [form, setForm] = useState(EMPTY)
  const [joined, setJoined] = useState({ month: '', year: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/confirmation-letter', { cache: 'no-store' })
      .then(r => r.json())
      .then(setStatus)
      .catch(() => setStatus({ error: 'Network error. Reload the page.' }))
  }, [])

  async function download(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/confirmation-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, ...form, joined: `${joined.year}-${joined.month}` }),
      })
      if (!res.ok) {
        setError((await res.json().catch(() => null))?.error ?? 'The letter could not be created.')
        return
      }
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = 'alata-confirmation-of-membership.pdf'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const field = (key: keyof typeof EMPTY, label: string, required: boolean) => (
    <label className="block">
      <span className="rd-eyebrow block text-[10px] text-earth-500">{label}</span>
      <input
        value={form[key]}
        maxLength={LIMITS[key]}
        required={required}
        onChange={e => setForm(prev => ({ ...prev, [key]: e.target.value }))}
        className="rd-field w-full"
      />
    </label>
  )

  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: thisYear - FIRST_JOIN_YEAR + 1 }, (_, i) => String(thisYear - i))

  return (
    <>
      <PageTitle title={<>Confirmation of <em>Membership</em></>} sub="A letter on the Association's paper to attach to a university or job application. Your name and team come from your account." />

      {status === null ? (
        <p className="mt-9 text-[13px] text-earth-600">Loading…</p>
      ) : status.error ? (
        <p role="alert" className="mt-9 text-[14px]">{status.error}</p>
      ) : status.missing?.length ? (
        <p role="alert" className="mt-9 max-w-[560px] border-y border-night/20 py-4 text-[14px]">
          The letter cannot be issued yet: your account is missing {status.missing.join(' and ')}. Ask the Board to add it.
        </p>
      ) : (
        <form onSubmit={download} className="mt-9 max-w-[560px] space-y-6">
          <SegmentedPills
            label="Type of application"
            options={[{ value: 'study', label: 'Study' }, { value: 'work', label: 'Work' }]}
            value={kind}
            onChange={setKind}
          />
          {field('programme', kind === 'study' ? 'Programme' : 'Position', true)}
          <fieldset>
            <legend className="rd-eyebrow text-[10px] text-earth-500">Member of the Association since</legend>
            <div className="flex gap-4">
              <select aria-label="Month" required value={joined.month} onChange={e => setJoined(j => ({ ...j, month: e.target.value }))} className="rd-field w-full">
                <option value="" disabled>Month</option>
                {MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
              </select>
              <select aria-label="Year" required value={joined.year} onChange={e => setJoined(j => ({ ...j, year: e.target.value }))} className="rd-field w-full">
                <option value="" disabled>Year</option>
                {years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </fieldset>
          {field('institution', kind === 'study' ? 'University' : 'Company', true)}
          {field('city', 'City (optional)', false)}
          {error && <p role="alert" className="text-[13px] text-[#8a2a1d]">{error}</p>}
          <button type="submit" disabled={busy} className={pillClass({ active: true })}>
            {busy ? 'Preparing…' : 'Download the PDF'}
          </button>
          <p className="text-[12px] text-earth-600">Each download is recorded and visible to the Board.</p>
        </form>
      )}
    </>
  )
}
