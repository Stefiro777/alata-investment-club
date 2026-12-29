'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'

/** Shown on Join Us while applications are closed. */
export default function WaitlistForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState('') // honeypot: must stay empty
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, consent, website }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) setError(json.error ?? 'Something went wrong. Please try again.')
      else setDone(true)
    } catch {
      setError('Network error. Please try again.')
    }
    setLoading(false)
  }

  if (done) {
    return (
      <div role="status" className="py-4">
        <p className="rd-display text-[clamp(36px,4vw,52px)] text-club">You are on the list.</p>
        <p className="mt-3 max-w-[460px] text-[15px] leading-[1.7] text-earth-700">We will email you when applications open.</p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <label className="block text-[12px] text-earth-700">
        Name
        <input required autoComplete="name" maxLength={150} value={name} onChange={e => setName(e.target.value)} className="rd-field" />
      </label>
      <label className="block text-[12px] text-earth-700">
        Email
        <input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} className="rd-field" />
      </label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={e => setWebsite(e.target.value)} className="absolute left-[-9999px] h-0 w-0" />
      <label className="flex items-start gap-3 text-[13px] leading-[1.6] text-earth-700 sm:col-span-2">
        <input required type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 accent-[#1a4a3a]" />
        <span>
          I agree that my name and email are used to tell me when applications open, as described in the{' '}
          <Link href="/privacy-policy" className="text-club underline underline-offset-4">privacy policy</Link>.
        </span>
      </label>
      {error && <p role="alert" className="text-[13px] text-[#8a2a1d] sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2">
        <button type="submit" disabled={loading} className="rd-italic mt-2 text-[clamp(36px,3.7vw,44px)] leading-[1.2] text-club hover:underline underline-offset-[0.18em] disabled:opacity-50">
          {loading ? 'Sending…' : 'Join the waiting list'}
        </button>
      </div>
    </form>
  )
}
