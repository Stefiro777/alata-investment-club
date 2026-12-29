import { NextRequest, NextResponse, after } from 'next/server'
import { getSessionMember } from '@/lib/auth'
import { getMemberAccess } from '@/lib/members-only'
import { createServiceClient } from '@/lib/supabase-server'
import { feeFor, formatEuro, isOperatingMember, parseRequest } from '@/lib/mentorship'
import { mentorshipPrice, sendNotice, withPhotoUrls, type MentorRow } from '@/lib/mentorship-server'

// Mentorship, members' side. Only a logged-in member with a paid-up membership
// gets anything: the 15 days of grace of the dashboard do not count here.
async function activeMember() {
  const access = await getMemberAccess()
  return access.active ? getSessionMember() : null
}

const forbidden = () => NextResponse.json({ error: 'Mentorship is reserved for active members.' }, { status: 403 })
const unavailable = () => NextResponse.json({ error: 'Mentorship is not available yet.' }, { status: 503 })

export async function GET() {
  const member = await activeMember()
  if (!member) return forbidden()
  const db = createServiceClient()

  const [mentors, mine, price] = await Promise.all([
    db.from('mentorship_mentors').select('*').eq('active', true).order('display_order').order('full_name'),
    db.from('mentorship_applications')
      .select('id, goal, interest_area, target_role, fee_cents, status, payment_status, created_at')
      .eq('member_id', member.id).order('created_at', { ascending: false }),
    mentorshipPrice(db),
  ])
  if (mentors.error || mine.error) return unavailable()

  return NextResponse.json({
    mentors: await withPhotoUrls(db, (mentors.data ?? []) as MentorRow[]),
    applications: mine.data ?? [],
    fee_cents: feeFor(isOperatingMember(member.role, member.teams), price),
  })
}

export async function POST(req: NextRequest) {
  const member = await activeMember()
  if (!member) return forbidden()
  const parsed = parseRequest(await req.json().catch(() => ({})))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const db = createServiceClient()
  const operating = isOperatingMember(member.role, member.teams)
  // The fee is fixed here, on the server, at the price of the day.
  const fee = feeFor(operating, await mentorshipPrice(db))
  const { error } = await db.from('mentorship_applications')
    .insert({ ...parsed, member_id: member.id, is_operative: operating, fee_cents: fee })
  if (error?.code === '23505') return NextResponse.json({ error: 'You already have a request waiting for the Board.' }, { status: 409 })
  if (error) { console.error('[mentorship] insert:', error.message); return unavailable() }

  after(() => sendNotice(
    'info@alatainvestmentclub.com',
    `Mentorship: nuova richiesta di ${member.full_name}`,
    `${member.full_name} (${member.email}) ha chiesto la mentorship.\nQuota: ${fee ? formatEuro(fee) : 'gratuita (operativo)'}\n\nObiettivo: ${parsed.goal}\nArea: ${parsed.interest_area}\nRuolo da conoscere: ${parsed.target_role}\n\nApprova o rifiuta dal Board panel > CRM > Mentorship.`,
  ))
  return NextResponse.json({ success: true })
}
