'use client'

import { useState } from 'react'

export default function UnsubscribeButton({ token }: { token: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function leave() {
    setState('busy')
    setError(null)
    try {
      const res = await fetch(`/api/waitlist/unsubscribe?token=${encodeURIComponent(token)}`, { method: 'POST' })
      const json = await res.json().catch(() => ({}))
      if (res.ok) { setState('done'); return }
      setError(json.error ?? 'Something went wrong. Please try again.')
    } catch {
      setError('Network error. Please try again.')
    }
    setState('idle')
  }

  if (state === 'done') {
    return <p role="status" className="mt-8 text-[16px] leading-[1.7] text-earth-700">Done: your name and email have been deleted from the waiting list.</p>
  }
  return (
    <div className="mt-8">
      <p className="max-w-[460px] text-[16px] leading-[1.7] text-earth-700">We will delete your name and email, and you will not hear from us about new intakes.</p>
      <button type="button" onClick={leave} disabled={state === 'busy'} className="rd-italic mt-8 text-[clamp(32px,3.5vw,42px)] text-club hover:underline underline-offset-[0.18em] disabled:opacity-50">
        {state === 'busy' ? 'Removing…' : 'Remove me'}
      </button>
      {error && <p role="alert" className="mt-4 text-[13px] text-[#8a2a1d]">{error}</p>}
    </div>
  )
}
