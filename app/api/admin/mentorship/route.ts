import { NextRequest, NextResponse, after } from 'next/server'
import { requirePrivilegedAccess } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase-server'
import { PHOTO_BUCKET, formatEuro, isLinkedInUrl, paymentOnDecision } from '@/lib/mentorship'
import { mentorshipPrice, sendNotice, withPhotoUrls, type MentorRow } from '@/lib/mentorship-server'

// Mentorship, Board side (BoD and Management): mentors, requests and price.
const forbidden = () => NextResponse.json({ error: 'Forbidden' }, { status: 403 })
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function GET() {
  if (!(await requirePrivilegedAccess())) return forbidden()
  const db = createServiceClient()
  const [mentors, applications, price] = await Promise.all([
    db.from('mentorship_mentors').select('*').order('display_order').order('full_name'),
    db.from('mentorship_applications')
      .select('*, member:club_members!mentorship_applications_member_id_fkey(full_name, email)')
      .order('created_at', { ascending: false }),
    mentorshipPrice(db),
  ])
  if (mentors.error || applications.error) {
    return bad('Mentorship is not set up in the database yet (SQL block C).', 503)
  }
  return NextResponse.json({
    mentors: await withPhotoUrls(db, (mentors.data ?? []) as MentorRow[]),
    applications: applications.data ?? [],
    price_cents: price,
  })
}

function mentorFields(body: Record<string, unknown>) {
  const text = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const full_name = text(body.full_name)
  const linkedin = text(body.linkedin_url, 300)
  if (!full_name) return { error: 'The name is required.' }
  if (linkedin && !isLinkedInUrl(linkedin)) return { error: 'The LinkedIn link must start with https://www.linkedin.com/' }
  const photo = text(body.photo_path, 300)
  return {
    full_name,
    role_title: text(body.role_title) || null,
    company: text(body.company) || null,
    linkedin_url: linkedin || null,
    photo_path: photo.startsWith('mentors/') ? photo : null,
    active: body.active !== false,
    display_order: Number.isInteger(body.display_order) ? (body.display_order as number) : 0,
  }
}

// POST: new mentor. PUT: edit a mentor. PATCH: price, decision or payment.
export async function POST(req: NextRequest) {
  if (!(await requirePrivilegedAccess())) return forbidden()
  const fields = mentorFields(await req.json().catch(() => ({})))
  if ('error' in fields) return bad(fields.error!)
  const { error } = await createServiceClient().from('mentorship_mentors').insert(fields)
  return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
}

export async function PUT(req: NextRequest) {
  if (!(await requirePrivilegedAccess())) return forbidden()
  const body = await req.json().catch(() => ({}))
  const fields = mentorFields(body)
  if ('error' in fields) return bad(fields.error!)
  if (typeof body.id !== 'string') return bad('id is required')
  const { error } = await createServiceClient().from('mentorship_mentors').update(fields).eq('id', body.id)
  return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
}

export async function PATCH(req: NextRequest) {
  const admin = await requirePrivilegedAccess()
  if (!admin) return forbidden()
  const body = (await req.json().catch(() => ({}))) as { price_cents?: unknown; id?: unknown; status?: unknown; paid?: unknown }
  const db = createServiceClient()

  if (body.price_cents !== undefined) {
    const cents = body.price_cents
    if (typeof cents !== 'number' || !Number.isInteger(cents) || cents < 0 || cents > 10_000_000) return bad('Enter a valid price.')
    const { error } = await db.from('mentorship_settings').upsert({ id: true, price_cents: cents })
    return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
  }

  if (typeof body.id !== 'string') return bad('id is required')
  if (body.paid === true) {
    const { error } = await db.from('mentorship_applications').update({ payment_status: 'paid' }).eq('id', body.id).eq('payment_status', 'due')
    return error ? bad(error.message, 500) : NextResponse.json({ ok: true })
  }

  const status = body.status
  if (status !== 'approved' && status !== 'rejected') return bad('A valid status is required.')
  const { data: current } = await db.from('mentorship_applications')
    .select('fee_cents, member:club_members!mentorship_applications_member_id_fkey(full_name, email)')
    .eq('id', body.id).maybeSingle()
  if (!current) return bad('Request not found.', 404)

  // Only a pending request can be decided, so two clicks send one email.
  const { data: updated, error } = await db.from('mentorship_applications')
    .update({ status, payment_status: paymentOnDecision(status, current.fee_cents), reviewed_by: admin.id, reviewed_at: new Date().toISOString() })
    .eq('id', body.id).eq('status', 'pending').select('id')
  if (error) return bad(error.message, 500)
  if (!updated?.length) return bad('This request has already been decided.', 409)

  const member = current.member as unknown as { full_name: string; email: string } | null
  if (member?.email) {
    const first = member.full_name.split(' ')[0]
    const text = status === 'approved'
      ? `Hi ${first},\n\nthe Board has approved your mentorship request.${current.fee_cents ? ` The fee is ${formatEuro(current.fee_cents)}: we will write to you about how to pay. Nothing is charged automatically.` : ''}\n\nWe will be in touch to arrange it.\nAlata Investment Club`
      : `Hi ${first},\n\nthank you for your mentorship request. The Board cannot take it on this time. Nothing is due.\n\nAlata Investment Club`
    after(() => sendNotice(member.email, 'Your mentorship request — Alata Investment Club', text))
  }
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest) {
  if (!(await requirePrivilegedAccess())) return forbidden()
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return bad('id is required')
  const db = createServiceClient()
  const { data } = await db.from('mentorship_mentors').select('photo_path').eq('id', id).maybeSingle()
  const { error } = await db.from('mentorship_mentors').delete().eq('id', id)
  if (error) return bad(error.message, 500)
  if (data?.photo_path) await db.storage.from(PHOTO_BUCKET).remove([data.photo_path])
  return NextResponse.json({ ok: true })
}
