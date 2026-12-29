import { NextRequest, NextResponse } from 'next/server'
import { getChatMember, getOpenSlots, getProfile } from '@/lib/alumni-chat-server'
import { createServiceClient } from '@/lib/supabase-server'
import { isMembershipActive } from '@/lib/membership'
import { BOOKING_ERRORS, CONTEXT_MAX, isBookable } from '@/lib/alumni-chat'

export const dynamic = 'force-dynamic'

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

// POST { alumnus, startsAt, context }
export async function POST(req: NextRequest) {
  const me = await getChatMember()
  if (!me) return refuse('Log in to book a call.', 401)
  if (!isMembershipActive(me)) return refuse('Alumni Chat is for active members.', 403)

  const body = await req.json().catch(() => null)
  const context = typeof body?.context === 'string' ? body.context.trim() : ''
  if (!context || context.length > CONTEXT_MAX) return refuse(`Tell the alumnus what the call is about (up to ${CONTEXT_MAX} characters).`, 400)
  if (body.alumnus === me.id) return refuse('You cannot book yourself.', 400)

  const db = createServiceClient()
  const { data: alumnus } = await db.from('club_members').select('*').eq('id', String(body.alumnus)).maybeSingle()
  const profile = alumnus ? await getProfile(alumnus.id) : null
  if (!alumnus || !isBookable(alumnus, profile)) return refuse('This alumnus cannot be booked right now.', 409)

  // Only a slot the alumnus really offers, then the database decides who gets it.
  const slot = (await getOpenSlots(alumnus.id)).find(s => s.startsAt === body.startsAt)
  if (!slot) return refuse('That time is no longer free. Pick another one.', 409)

  const { data: bookingId, error } = await db.rpc('book_alumni_chat', {
    p_alumnus: alumnus.id, p_member: me.id, p_starts_at: slot.startsAt, p_context: context, p_link: profile!.meeting_link,
  })
  if (error) {
    const known = BOOKING_ERRORS[error.message]
    if (!known) console.error('[alumni-chat] booking failed:', error.message)
    return refuse(known ?? 'The call could not be booked. Please try again later.', known ? 409 : 500)
  }

  return NextResponse.json({ id: bookingId })
}
