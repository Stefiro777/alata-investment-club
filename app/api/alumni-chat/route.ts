import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase-server'
import { getChatMember, courseOf } from '@/lib/alumni-chat-server'
import { isMembershipActive } from '@/lib/membership'
import { bookingWindow, isBookable, romeMonth } from '@/lib/alumni-chat'

export const dynamic = 'force-dynamic'

// GET — the visible alumni and the caller's own bookings.
export async function GET() {
  const me = await getChatMember()
  if (!me) return NextResponse.json({ error: 'Log in to use Alumni Chat.' }, { status: 401 })
  if (!isMembershipActive(me)) return NextResponse.json({ error: 'Alumni Chat is for active members.' }, { status: 403 })

  const db = createServiceClient()
  const [profiles, bookings] = await Promise.all([
    db.from('alumni_chat_profiles').select('*').eq('visible', true),
    db.from('alumni_chat_bookings').select('id, alumnus_id, starts_at, meeting_link, cancelled_at').eq('member_id', me.id).order('starts_at', { ascending: false }),
  ])
  if (profiles.error || bookings.error) {
    console.error('[alumni-chat]', profiles.error?.message ?? bookings.error?.message)
    return NextResponse.json({ error: 'Alumni Chat is not available yet.' }, { status: 503 })
  }

  const ids = [...new Set([...profiles.data.map(p => p.member_id), ...bookings.data.map(b => b.alumnus_id)])]
  const { data: people } = await db.from('club_members').select('*').in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
  const byId = new Map((people ?? []).map(p => [p.id, p]))

  const alumni = profiles.data.flatMap(profile => {
    const m = byId.get(profile.member_id)
    if (!m || m.role !== 'alumni' || m.membership_removed_at || m.id === me.id) return []
    // The call link stays on the server until a call is booked.
    return [{
      id: m.id, name: m.full_name, photo: m.photo_url, linkedin: m.linkedin_url, course: courseOf(m),
      company: profile.company, position: profile.position, bookable: isBookable(m, profile),
    }]
  }).sort((a, b) => a.name.localeCompare(b.name))

  const month = romeMonth(new Date())
  return NextResponse.json({
    alumni,
    window: bookingWindow(),
    bookedThisMonth: bookings.data.some(b => !b.cancelled_at && romeMonth(b.starts_at) === month),
    bookings: bookings.data.map(b => ({ id: b.id, startsAt: b.starts_at, link: b.meeting_link, cancelled: !!b.cancelled_at, alumnus: byId.get(b.alumnus_id)?.full_name ?? 'Alumnus' })),
  })
}
