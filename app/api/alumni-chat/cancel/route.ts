import { NextRequest, NextResponse } from 'next/server'
import { requirePrivilegedAccess } from '@/lib/auth'
import { getChatMember } from '@/lib/alumni-chat-server'
import { createServiceClient } from '@/lib/supabase-server'
import { cancellationEmail } from '@/lib/alumni-chat-email'
import { sendChatMail } from '@/lib/alumni-chat-send'

export const dynamic = 'force-dynamic'

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

// POST { id } — the member, the alumnus or the Board cancel a call not yet started.
export async function POST(req: NextRequest) {
  const me = await getChatMember()
  if (!me) return refuse('Log in to cancel a call.', 401)
  const id = (await req.json().catch(() => null))?.id
  if (typeof id !== 'string') return refuse('Call not found.', 404)

  const db = createServiceClient()
  const { data: booking } = await db.from('alumni_chat_bookings').select('id, member_id, alumnus_id').eq('id', id).maybeSingle()
  const party = !!booking && (booking.member_id === me.id || booking.alumnus_id === me.id)
  // Same answer for "not yours" and "does not exist".
  if (!booking || (!party && !(await requirePrivilegedAccess()))) return refuse('Call not found.', 404)

  // One statement, so two clicks cannot cancel (and mail) twice.
  const { data: cancelled, error } = await db.from('alumni_chat_bookings')
    .update({ cancelled_at: new Date().toISOString(), cancelled_by: me.id })
    .eq('id', id).is('cancelled_at', null).gt('starts_at', new Date().toISOString())
    .select('starts_at').maybeSingle()
  if (error) {
    console.error('[alumni-chat] cancel failed:', error.message)
    return refuse('The call could not be cancelled. Please try again later.', 500)
  }
  if (!cancelled) return refuse('This call was already cancelled or has started.', 409)

  const { data: people } = await db.from('club_members').select('id, full_name, email').in('id', [booking.member_id, booking.alumnus_id])
  const member = people?.find(p => p.id === booking.member_id)
  const alumnus = people?.find(p => p.id === booking.alumnus_id)
  if (member && alumnus) {
    await Promise.all([[member, alumnus], [alumnus, member]].map(([to, other]) =>
      sendChatMail(to.email, cancellationEmail({ to: to.full_name, otherName: other.full_name, startsAt: cancelled.starts_at, cancelledBy: me.full_name }))))
  }
  return NextResponse.json({ success: true })
}
