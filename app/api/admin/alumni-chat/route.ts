import { NextResponse } from 'next/server'
import { requirePrivilegedAccess } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

// GET — every alumnus with their switch, and every booked call. BoD and Management only.
export async function GET() {
  if (!(await requirePrivilegedAccess())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const db = createServiceClient()
  const [alumni, profiles, bookings] = await Promise.all([
    db.from('club_members').select('id, full_name').eq('role', 'alumni').is('membership_removed_at', null).order('full_name'),
    db.from('alumni_chat_profiles').select('member_id, visible, meeting_link'),
    db.from('alumni_chat_bookings').select('id, alumnus_id, member_id, starts_at, context, notified_at, cancelled_at').order('starts_at', { ascending: false }).limit(500),
  ])
  const failed = alumni.error ?? profiles.error ?? bookings.error
  if (failed) {
    console.error('[alumni-chat] admin:', failed.message)
    return NextResponse.json({ error: 'Alumni Chat is not set up yet: run the SQL for it.' }, { status: 503 })
  }

  const ids = [...new Set(bookings.data!.flatMap(b => [b.alumnus_id, b.member_id]))]
  const { data: people } = ids.length ? await db.from('club_members').select('id, full_name').in('id', ids) : { data: [] }
  const name = new Map((people ?? []).map(p => [p.id, p.full_name as string]))
  const profile = new Map(profiles.data!.map(p => [p.member_id, p]))

  return NextResponse.json({
    alumni: alumni.data!.map(a => ({ id: a.id, name: a.full_name, visible: !!profile.get(a.id)?.visible, hasLink: !!profile.get(a.id)?.meeting_link })),
    bookings: bookings.data!.map(b => ({
      id: b.id, startsAt: b.starts_at, context: b.context, mailSent: !!b.notified_at, cancelled: !!b.cancelled_at,
      alumnus: name.get(b.alumnus_id) ?? 'Alumnus', member: name.get(b.member_id) ?? 'Member',
    })),
  })
}
