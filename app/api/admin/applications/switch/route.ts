import { NextRequest, NextResponse, after } from 'next/server'
import { requirePrivilegedAccess } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase-server'
import { drainWaitlist, queueOpening } from '@/lib/waitlist-send'

export const maxDuration = 60

// GET  → how many people are on the waiting list (for the confirmation).
// POST { open } → the applications switch. Opening queues one email per person
// on the list and sends the first batches after the response.
export async function GET() {
  if (!(await requirePrivilegedAccess())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { count, error } = await createServiceClient().from('application_waitlist').select('*', { count: 'exact', head: true })
  return NextResponse.json({ waiting: error ? null : count ?? 0 })
}

export async function POST(req: NextRequest) {
  if (!(await requirePrivilegedAccess())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const body = (await req.json().catch(() => ({}))) as { open?: unknown }
  if (typeof body.open !== 'boolean') return NextResponse.json({ error: 'open is required' }, { status: 400 })

  const db = createServiceClient()
  const { error } = await db.from('settings')
    .upsert({ key: 'applications_open', value: body.open ? 'true' : 'false' }, { onConflict: 'key' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!body.open) return NextResponse.json({ open: false })

  try {
    const queued = await queueOpening(db)
    after(async () => {
      try { await drainWaitlist() } catch (e) { console.error('[waitlist] send failed:', e) }
    })
    return NextResponse.json({ open: true, queued })
  } catch (e) {
    console.error('[waitlist] queue failed:', e)
    return NextResponse.json({ open: true, warning: 'Applications are open, but the waiting list was not notified. Close and open them again to retry.' })
  }
}
