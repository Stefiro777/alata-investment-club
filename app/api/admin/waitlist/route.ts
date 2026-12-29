import { NextRequest, NextResponse } from 'next/server'
import { requirePrivilegedAccess } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase-server'

// The waiting list, for BoD and Management only.
export async function GET() {
  if (!(await requirePrivilegedAccess())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const db = createServiceClient()
  const { data, error } = await db.from('application_waitlist')
    .select('id, name, email, phone, degree_programme, motivation, created_at').order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const { data: opening } = await db.from('application_openings')
    .select('id, opened_at').order('opened_at', { ascending: false }).limit(1).maybeSingle()
  let sends: Record<string, number> | null = null
  if (opening) {
    const { data: rows } = await db.from('application_waitlist_sends').select('status').eq('opening_id', opening.id)
    sends = {}
    for (const r of rows ?? []) sends[r.status] = (sends[r.status] ?? 0) + 1
  }
  return NextResponse.json({ data, opening: opening ? { opened_at: opening.opened_at, sends } : null })
}

export async function DELETE(req: NextRequest) {
  if (!(await requirePrivilegedAccess())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
  const { error } = await createServiceClient().from('application_waitlist').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
