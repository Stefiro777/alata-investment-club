import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { normalizePhone, PHONE_ERROR } from '@/lib/phone'
import { Resend } from 'resend'
import { confirmationEmail } from '@/lib/application-emails'

const supabase = createSupabaseAdmin(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const resend = new Resend(process.env.RESEND_API_KEY)
const FROM = 'Alata Investment Club <noreply@alatainvestmentclub.com>'
const CONTACT = 'info@alatainvestmentclub.com'

/** The applicant's confirmation. A failure here never loses or rejects the application. */
async function sendConfirmation(record: Parameters<typeof confirmationEmail>[0]) {
  const to = typeof record.email === 'string' ? record.email : ''
  if (!to) return
  const { subject, html, text } = confirmationEmail(record, CONTACT)
  let status = 'sent'
  let error: string | null = null
  try {
    const res = await resend.emails.send({ from: FROM, to, replyTo: CONTACT, subject, html, text })
    if (res.error) { status = 'failed'; error = res.error.message }
  } catch (e) {
    status = 'failed'
    error = e instanceof Error ? e.message : String(e)
  }
  if (error) console.error('application confirmation failed:', error)
  try {
    await supabase.from('email_log').insert({ kind: 'application_confirmation', recipient: to, subject, status, error })
  } catch { /* the log is a convenience */ }
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
// POST /api/applications — public. Only the Member request: operating members
// join by invitation, so the Analyst track is not accepted any more.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (body.track !== 'member') {
    return NextResponse.json({ error: 'Only Member requests are accepted.' }, { status: 410 })
  }

  const nome = str(body.nome, 100)
  const cognome = str(body.cognome, 100)
  const email = str(body.email, 254)
  const degree = str(body.degree_programme, 150)
  const motivazione = str(body.motivazione, 3000)

  if (!nome || !cognome || !degree || !motivazione) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'A valid email is required.' }, { status: 400 })
  }
  const telephone = normalizePhone(body.telephone_number)
  if (!telephone) return NextResponse.json({ error: PHONE_ERROR }, { status: 400 })
  if (motivazione.split(/\s+/).filter(Boolean).length > 200) {
    return NextResponse.json({ error: 'Motivation must not exceed 200 words.' }, { status: 400 })
  }

  // Respect the "applications open" switch server-side too.
  const { data: setting } = await supabase
    .from('settings').select('value').eq('key', 'applications_open').maybeSingle()
  if (setting?.value !== 'true') {
    return NextResponse.json({ error: 'Applications are currently closed.' }, { status: 403 })
  }

  const base = {
    nome,
    cognome,
    email,
    telephone_number: telephone,
    anno_di_studio: 'Member request',
    degree_programme: degree,
    team: 'member',
  }

  const { error } = await supabase.from('applications').insert({ ...base, motivazione, track: 'member' })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  // Who has applied no longer needs to be told that applications are open.
  await supabase.from('application_waitlist').delete().eq('email', email.toLowerCase())
  await sendConfirmation({ ...base, motivazione, track: 'member' })
  return NextResponse.json({ success: true })
}
