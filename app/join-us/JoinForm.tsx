'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { isValidPhone, PHONE_ERROR } from '@/lib/phone'

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`block text-[12px] text-earth-700 ${wide ? 'sm:col-span-2' : ''}`}>
      {label}
      {children}
    </label>
  )
}

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length
/** Board J6: the Member request. */
export default function JoinForm() {
  const [nome, setNome] = useState('')
  const [cognome, setCognome] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [degree, setDegree] = useState('')
  const [motivation, setMotivation] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!isValidPhone(phone)) { setError(PHONE_ERROR); return }
    if (wordCount(motivation) > 200) { setError('Keep the motivation under 200 words.'); return }
    setLoading(true)
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          track: 'member',
          nome: nome.trim(),
          cognome: cognome.trim(),
          email: email.trim(),
          telephone_number: phone.trim(),
          degree_programme: degree.trim(),
          motivazione: motivation.trim(),
        }),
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
        <p className="rd-display text-[clamp(36px,4vw,52px)] text-club">Request received.</p>
        <p className="mt-3 max-w-[460px] text-[15px] leading-[1.7] text-earth-700">
          Thank you. We read every request; if it is a good fit, you receive the payment link for the annual fee and your membership card.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <Field label="First name"><input required autoComplete="given-name" value={nome} onChange={e => setNome(e.target.value)} className="rd-field" /></Field>
      <Field label="Last name"><input required autoComplete="family-name" value={cognome} onChange={e => setCognome(e.target.value)} className="rd-field" /></Field>
      <Field label="Email"><input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="rd-field" /></Field>
      <Field label="Phone"><input required type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+39" className="rd-field" /></Field>
      <Field label="Degree course and year, or what you do" wide>
        <input required value={degree} onChange={e => setDegree(e.target.value)} className="rd-field" />
      </Field>
      <Field label="Why do you want to be part of the club?" wide>
        <textarea required rows={2} value={motivation} onChange={e => setMotivation(e.target.value)} className="rd-field" />
        <span className={`mt-1 block text-right text-[11px] ${wordCount(motivation) > 200 ? 'text-[#8a2a1d]' : 'text-earth-500'}`}>{wordCount(motivation)}/200 words</span>
      </Field>

      {error && <p role="alert" className="text-[13px] text-[#8a2a1d] sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2">
        <button type="submit" disabled={loading} className="rd-italic mt-2 text-[clamp(36px,3.7vw,44px)] leading-[1.2] text-club hover:underline underline-offset-[0.18em] disabled:opacity-50">
          {loading ? 'Sending…' : 'Send request'}
        </button>
      </div>
    </form>
  )
}
