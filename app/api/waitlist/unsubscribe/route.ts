import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase-server'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// POST /api/waitlist/unsubscribe?token=… — deletes the entry. Used by the button
// on /waitlist/unsubscribe and by the mail clients' one-click unsubscribe. POST
// only: link scanners that open every URL in an email remove nobody.
export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') ?? ''
  if (!UUID_RE.test(token)) return NextResponse.json({ error: 'This link is not valid.' }, { status: 400 })
  const { error } = await createServiceClient().from('application_waitlist').delete().eq('unsubscribe_token', token)
  if (error) return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  return NextResponse.json({ success: true })
}
