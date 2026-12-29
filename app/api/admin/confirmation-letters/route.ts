import { NextRequest, NextResponse } from 'next/server'
import { requirePrivilegedAccess } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

const OPERATING = ['lab', 'media', 'events', 'career', 'director', 'bod']

// GET — the letters issued, and the operating members with their joining date.
export async function GET() {
  if (!(await requirePrivilegedAccess())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const db = createServiceClient()
  const [members, downloads] = await Promise.all([
    db.from('club_members').select('*').in('role', OPERATING).is('membership_removed_at', null).order('full_name'),
    db.from('confirmation_downloads').select('*').order('issued_at', { ascending: false }).limit(500),
  ])
  if (members.error) return NextResponse.json({ error: members.error.message }, { status: 500 })
  return NextResponse.json({
    members: (members.data ?? []).map(m => ({ id: m.id, full_name: m.full_name, role: m.role, joined_on: m.joined_on ?? null })),
    downloads: downloads.data ?? [],
    // Missing table = the SQL has not been run yet.
    setupError: downloads.error?.message ?? null,
  })
}

// PATCH { id, joined_on } — the date a member joined the Association.
export async function PATCH(req: NextRequest) {
  if (!(await requirePrivilegedAccess())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { id, joined_on } = await req.json().catch(() => ({}))
  const date = typeof joined_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(joined_on) ? joined_on : null
  if (typeof id !== 'string' || (joined_on && !date)) return NextResponse.json({ error: 'Invalid date' }, { status: 400 })
  // The club was founded in 2023, and nobody joins in the future.
  if (date && (date < '2023-01-01' || date > new Date().toISOString().slice(0, 10))) {
    return NextResponse.json({ error: 'The date must be between 2023 and today.' }, { status: 400 })
  }
  const { error } = await createServiceClient().from('club_members').update({ joined_on: date }).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
