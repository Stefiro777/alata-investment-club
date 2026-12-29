import { NextRequest, NextResponse } from 'next/server'
import { requirePrivilegedAccess } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase-server'
import { getAvailability, getChatMember, getProfile } from '@/lib/alumni-chat-server'
import { parseAvailability, parseMeetingLink } from '@/lib/alumni-chat'

export const dynamic = 'force-dynamic'

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

/**
 * Whose settings are being managed: the caller's own (alumni only), or any
 * alumnus for the Board (BoD and Management). Visibility is the Board's alone.
 */
async function target(req: NextRequest) {
  const me = await getChatMember()
  if (!me) return null
  const board = !!(await requirePrivilegedAccess())
  const id = req.nextUrl.searchParams.get('alumnus') || me.id
  if (id !== me.id && !board) return null
  const member = id === me.id ? me
    : (await createServiceClient().from('club_members').select('*').eq('id', id).maybeSingle()).data
  if (!member || member.role !== 'alumni' || member.membership_removed_at) return null
  return { member, board }
}

// GET — profile, availability and the calls booked with this alumnus.
export async function GET(req: NextRequest) {
  const found = await target(req)
  if (!found) return refuse('This page is for alumni.', 403)
  const db = createServiceClient()
  try {
    const [profile, availability, bookings] = await Promise.all([
      getProfile(found.member.id),
      getAvailability(found.member.id),
      db.from('alumni_chat_bookings').select('id, member_id, starts_at, context, cancelled_at').eq('alumnus_id', found.member.id).order('starts_at', { ascending: false }),
    ])
    if (bookings.error) throw new Error(bookings.error.message)
    const ids = bookings.data.map(b => b.member_id)
    const { data: people } = ids.length ? await db.from('club_members').select('id, full_name, email').in('id', ids) : { data: [] }
    const byId = new Map((people ?? []).map(p => [p.id, p]))
    const callIds = bookings.data.map(b => b.id)
    const { data: documents } = callIds.length ? await db.from('alumni_chat_documents').select('id, name, booking_id').in('booking_id', callIds) : { data: [] }
    return NextResponse.json({
      name: found.member.full_name,
      board: found.board,
      profile,
      availability,
      bookings: bookings.data.map(b => ({
        id: b.id, startsAt: b.starts_at, context: b.context, cancelled: !!b.cancelled_at,
        documents: (documents ?? []).filter(d => d.booking_id === b.id).map(d => ({ id: d.id, name: d.name })),
        member: byId.get(b.member_id)?.full_name ?? 'Member', email: byId.get(b.member_id)?.email ?? null,
      })),
    })
  } catch (err) {
    console.error('[alumni-chat] manage:', err)
    return refuse('Alumni Chat is not available yet.', 503)
  }
}

// PATCH { meeting_link?, company?, position?, visible? (Board only) }
export async function PATCH(req: NextRequest) {
  const found = await target(req)
  if (!found) return refuse('Not allowed.', 403)
  const body = await req.json().catch(() => ({}))
  const update: Record<string, unknown> = { member_id: found.member.id, updated_at: new Date().toISOString() }
  if ('meeting_link' in body) {
    const parsed = parseMeetingLink(body.meeting_link)
    if ('error' in parsed) return refuse(parsed.error, 400)
    update.meeting_link = parsed.link
  }
  for (const key of ['company', 'position'] as const) {
    if (key in body) update[key] = typeof body[key] === 'string' ? body[key].trim().slice(0, 80) || null : null
  }
  if ('visible' in body) {
    if (!found.board) return refuse('Only the Board can change who is visible.', 403)
    update.visible = body.visible === true
  }
  const { error } = await createServiceClient().from('alumni_chat_profiles').upsert(update, { onConflict: 'member_id' })
  if (error) return refuse('Could not save.', 500)
  return NextResponse.json({ success: true })
}

// POST — a new availability window.
export async function POST(req: NextRequest) {
  const found = await target(req)
  if (!found) return refuse('Not allowed.', 403)
  const row = parseAvailability(await req.json().catch(() => null))
  if ('error' in row) return refuse(row.error, 400)
  const { error } = await createServiceClient().from('alumni_chat_availability').insert({ ...row, member_id: found.member.id })
  if (error) return refuse('Could not save.', 500)
  return NextResponse.json({ success: true })
}

// DELETE ?id=<availability id> — only a window of the managed alumnus. Calls already booked stay.
export async function DELETE(req: NextRequest) {
  const found = await target(req)
  if (!found) return refuse('Not allowed.', 403)
  const { error } = await createServiceClient().from('alumni_chat_availability').delete()
    .eq('id', req.nextUrl.searchParams.get('id') ?? '').eq('member_id', found.member.id)
  if (error) return refuse('Could not remove.', 500)
  return NextResponse.json({ success: true })
}
