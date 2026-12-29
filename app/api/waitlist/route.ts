import { createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase-server'
import { parseSignup } from '@/lib/waitlist'

const MAX_PER_HOUR = 5

// POST /api/waitlist — public sign-up to the applications waiting list.
// Honeypot, a per-IP limit kept in the database (only a hash of the address is
// stored, for one day) and the same answer for new and repeated emails, so the
// form never says who is on the list.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  if (typeof body.website === 'string' && body.website.trim() !== '') return NextResponse.json({ success: true })

  const signup = parseSignup(body)
  if ('error' in signup) return NextResponse.json({ error: signup.error }, { status: 400 })

  const db = createServiceClient()
  const failed = () => NextResponse.json({ error: 'Could not join the waiting list. Please try again.' }, { status: 500 })

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const ipHash = createHash('sha256').update(`${process.env.SUPABASE_SERVICE_ROLE_KEY}:${ip}`).digest('hex')
  await db.from('signup_rate_limit').delete().lt('created_at', new Date(Date.now() - 24 * 3_600_000).toISOString())
  const { count, error: limitError } = await db.from('signup_rate_limit')
    .select('*', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', new Date(Date.now() - 3_600_000).toISOString())
  if (limitError) { console.error('[waitlist] rate limit:', limitError.message); return failed() }
  if ((count ?? 0) >= MAX_PER_HOUR) return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
  await db.from('signup_rate_limit').insert({ ip_hash: ipHash })

  const { error } = await db.from('application_waitlist').insert(signup)
  // 23505: already on the list.
  if (error && error.code !== '23505') { console.error('[waitlist] insert:', error.code, error.message); return failed() }
  return NextResponse.json({ success: true })
}
