import { NextRequest, NextResponse } from 'next/server'
import { requirePrivilegedAccess } from '@/lib/auth'
import { getChatMember } from '@/lib/alumni-chat-server'
import { createServiceClient } from '@/lib/supabase-server'
import { DOCUMENTS_BUCKET } from '@/lib/alumni-chat'

export const dynamic = 'force-dynamic'

// GET — a document of a booking: for who booked, the alumnus booked and the Board.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getChatMember()
  if (!me) {
    const login = new URL('/login', req.url)
    login.searchParams.set('redirectTo', '/dashboard/alumni-chat/me')
    return NextResponse.redirect(login)
  }

  const { id } = await params
  const db = createServiceClient()
  const { data: doc } = await db.from('alumni_chat_documents').select('path, name, booking_id').eq('id', id).maybeSingle()
  const { data: booking } = doc
    ? await db.from('alumni_chat_bookings').select('member_id, alumnus_id').eq('id', doc.booking_id).maybeSingle()
    : { data: null }
  const allowed = !!booking && (booking.member_id === me.id || booking.alumnus_id === me.id || !!(await requirePrivilegedAccess()))
  // Same answer for "not yours" and "does not exist".
  if (!doc || !allowed) return NextResponse.json({ error: 'Document not found.' }, { status: 404 })

  const { data, error } = await db.storage.from(DOCUMENTS_BUCKET).createSignedUrl(doc.path, 60, { download: doc.name })
  if (error) return NextResponse.json({ error: 'Document not available.' }, { status: 404 })
  return NextResponse.redirect(data.signedUrl)
}
