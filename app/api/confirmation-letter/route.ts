import { NextRequest, NextResponse } from 'next/server'
import { getSessionMember } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase-server'
import { canRequestLetter, letterText, missingData, parseLetterRequest } from '@/lib/confirmation-letter'
import { buildConfirmationPdf } from '@/lib/confirmation-pdf'

export const dynamic = 'force-dynamic'

// The member is always the one of the session: the browser never names who the letter is for.
async function sessionLetterMember() {
  const session = await getSessionMember()
  if (!session) return { status: 401 as const }
  const { data } = await createServiceClient().from('club_members').select('*').eq('id', session.id).maybeSingle()
  if (!canRequestLetter(data)) return { status: 403 as const }
  return { status: 200 as const, member: data }
}

const DENIED = { 401: 'Log in to download your letter.', 403: 'The letter is available to active operating members only.' }

// GET — can I download it, and is anything missing from my account?
export async function GET() {
  const found = await sessionLetterMember()
  if (found.status !== 200) return NextResponse.json({ error: DENIED[found.status] }, { status: found.status })
  return NextResponse.json({ name: found.member.full_name, missing: missingData(found.member) })
}

// POST { kind, programme, institution, city?, joined: "YYYY-MM" } — the PDF.
export async function POST(req: NextRequest) {
  const found = await sessionLetterMember()
  if (found.status !== 200) return NextResponse.json({ error: DENIED[found.status] }, { status: found.status })
  const { member } = found

  const missing = missingData(member)
  if (missing.length) {
    return NextResponse.json({ error: `Your account is missing ${missing.join(' and ')}. Ask the Board to add it.` }, { status: 409 })
  }
  const request = parseLetterRequest(await req.json().catch(() => null))
  if ('error' in request) return NextResponse.json(request, { status: 400 })

  let pdf: Uint8Array
  try {
    pdf = await buildConfirmationPdf(letterText(member, request))
  } catch (err) {
    console.error('[confirmation-letter] PDF failed:', err)
    return NextResponse.json({ error: 'The letter could not be created. Try shorter names.' }, { status: 500 })
  }

  // No record, no letter: the Board must be able to see every one issued.
  const { error } = await createServiceClient().from('confirmation_downloads').insert({
    member_id: member.id,
    full_name: member.full_name,
    kind: request.kind,
    programme: request.programme,
    institution: request.institution,
    city: request.city,
    // Declared by the member; the date on the account, if any, is kept next to it.
    joined_month: `${request.joined}-01`,
    account_joined_on: member.joined_on ?? null,
  })
  if (error) {
    console.error('[confirmation-letter] log failed:', error.message)
    return NextResponse.json({ error: 'The letter is not available yet. Please try again later.' }, { status: 503 })
  }

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="alata-confirmation-of-membership.pdf"',
      'Cache-Control': 'no-store',
    },
  })
}
