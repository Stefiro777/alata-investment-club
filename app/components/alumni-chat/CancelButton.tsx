'use client'

import { useState } from 'react'

/** Cancels a call after a confirmation; both sides are told by mail. */
export default function CancelButton({ id, startsAt, onDone }: { id: string; startsAt: string; onDone: (error: string | null) => void }) {
  const [busy, setBusy] = useState(false)
  // A call that has started can no longer be cancelled (the server checks too).
  if (new Date(startsAt) <= new Date()) return null

  async function cancel() {
    if (!window.confirm('Cancel this call? Both of you will be told by email.')) return
    setBusy(true)
    try {
      const res = await fetch('/api/alumni-chat/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const j = await res.json().catch(() => ({}))
      onDone(res.ok ? null : j.error ?? 'The call could not be cancelled.')
    } catch {
      onDone('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" onClick={cancel} disabled={busy} className="text-[13px] underline underline-offset-4 disabled:opacity-50">
      {busy ? 'Cancelling…' : 'Cancel call'}
    </button>
  )
}
