import { NextRequest, NextResponse } from 'next/server'
import { getChatMember, getOpenSlots, getProfile } from '@/lib/alumni-chat-server'
import { createServiceClient } from '@/lib/supabase-server'
import { isMembershipActive } from '@/lib/membership'
import { bookingWindow, isBookable } from '@/lib/alumni-chat'

export const dynamic = 'force-dynamic'

// GET ?alumnus=<id> — the free one-hour slots, only while bookings are open.
export async function GET(req: NextRequest) {
  const me = await getChatMember()
  if (!me || !isMembershipActive(me)) return NextResponse.json({ error: 'Alumni Chat is for active members.' }, { status: 403 })
  if (!bookingWindow().open) return NextResponse.json({ slots: [] })
  const id = req.nextUrl.searchParams.get('alumnus') ?? ''
  const { data: alumnus } = await createServiceClient().from('club_members').select('*').eq('id', id).maybeSingle()
  if (!alumnus || !isBookable(alumnus, await getProfile(id))) return NextResponse.json({ slots: [] })
  return NextResponse.json({ slots: await getOpenSlots(id) })
}
