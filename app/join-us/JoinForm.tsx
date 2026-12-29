'use client'

import { useState, type FormEvent } from 'react'
import { parseMemberRequest } from '@/lib/member-request'
import MemberFields, { EMPTY_REQUEST } from './MemberFields'

/** Board J6: the Member request. */
export default function JoinForm() {
  const [request, setRequest] = useState(EMPTY_REQUEST)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const parsed = parseMemberRequest(request)
    if ('error' in parsed) { setError(parsed.error); return }
    setLoading(true)
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track: 'member', ...parsed }),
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
          Thank you. We read every request; if it is a good fit, you receive an invitation: your first month is free, then you pay the annual fee.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      <MemberFields value={request} onChange={setRequest} />

      {error && <p role="alert" className="text-[13px] text-[#8a2a1d] sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2">
        <button type="submit" disabled={loading} className="rd-italic mt-2 text-[clamp(36px,3.7vw,44px)] leading-[1.2] text-club hover:underline underline-offset-[0.18em] disabled:opacity-50">
          {loading ? 'Sending…' : 'Send request'}
        </button>
      </div>
    </form>
  )
}
