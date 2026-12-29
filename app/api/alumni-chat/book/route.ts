import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { courseOf, getChatMember, getOpenSlots, getProfile } from '@/lib/alumni-chat-server'
import { createServiceClient } from '@/lib/supabase-server'
import { isMembershipActive } from '@/lib/membership'
import { BOOKING_ERRORS, CONTEXT_MAX, DOCUMENTS_BUCKET, MAX_FILES, bookingWindow, fileError, isBookable, isOwnDocumentPath } from '@/lib/alumni-chat'
import { alumniBookingEmail } from '@/lib/alumni-chat-email'
import { roleLabel } from '@/lib/roles'

export const dynamic = 'force-dynamic'

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

const FROM = 'Alata Investment Club <noreply@alatainvestmentclub.com>'
const SITE = 'https://alatainvestmentclub.com'

type Doc = { path: string; name: string; size: number }

/** The files the browser says it uploaded, checked against what storage really holds. */
async function checkedDocuments(input: unknown, memberId: string): Promise<Doc[] | null> {
  if (input === undefined) return []
  if (!Array.isArray(input) || input.length > MAX_FILES) return null
  const bucket = createServiceClient().storage.from(DOCUMENTS_BUCKET)
  const docs: Doc[] = []
  for (const item of input) {
    if (!isOwnDocumentPath(item?.path, memberId) || typeof item.name !== 'string') return null
    const { data } = await bucket.info(item.path)
    const name = item.name.slice(-120)
    if (!data || fileError({ name: item.path, size: data.size ?? 0 })) return null
    docs.push({ path: item.path, name, size: data.size! })
  }
  return docs
}

// POST { alumnus, startsAt, context, documents?: [{ path, name }] }
export async function POST(req: NextRequest) {
  const me = await getChatMember()
  if (!me) return refuse('Log in to book a call.', 401)
  if (!isMembershipActive(me)) return refuse('Alumni Chat is for active members.', 403)

  if (!bookingWindow().open) return refuse(BOOKING_ERRORS.closed, 409)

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

  const documents = await checkedDocuments(body.documents, me.id)
  if (!documents) return refuse('A document could not be checked. Attach it again.', 400)

  const { data: bookingId, error } = await db.rpc('book_alumni_chat', {
    p_alumnus: alumnus.id, p_member: me.id, p_starts_at: slot.startsAt, p_context: context, p_link: profile!.meeting_link,
  })
  if (error) {
    const known = BOOKING_ERRORS[error.message]
    if (!known) console.error('[alumni-chat] booking failed:', error.message)
    return refuse(known ?? 'The call could not be booked. Please try again later.', known ? 409 : 500)
  }

  // The booking stands from here on: a failed attachment or mail is logged and shown to the Board.
  let attached: { id: string; name: string }[] = []
  if (documents.length) {
    const inserted = await db.from('alumni_chat_documents').insert(documents.map(d => ({ ...d, booking_id: bookingId }))).select('id, name')
    if (inserted.error) console.error('[alumni-chat] documents not attached:', inserted.error.message)
    else attached = inserted.data
  }

  try {
    const mail = alumniBookingEmail({
      alumnusName: alumnus.full_name,
      member: { name: me.full_name, role: roleLabel(me.role), course: courseOf(me) ?? me.title ?? null, email: me.email, linkedin: me.linkedin_url },
      startsAt: slot.startsAt,
      link: profile!.meeting_link!,
      context,
      documents: attached.map(d => ({ name: d.name, url: `${SITE}/api/alumni-chat/documents/${d.id}` })),
    })
    const sent = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: FROM, to: alumnus.email, ...mail })
    if (sent.error) throw new Error(sent.error.message)
    await db.from('alumni_chat_bookings').update({ notified_at: new Date().toISOString() }).eq('id', bookingId)
  } catch (err) {
    console.error('[alumni-chat] mail to the alumnus failed:', err)
  }

  return NextResponse.json({ id: bookingId })
}
