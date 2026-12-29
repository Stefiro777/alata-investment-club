import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { requireTeamAccess } from '@/lib/auth'
import { isEventFullError } from '@/lib/event-capacity'
import { normalizePhone, PHONE_ERROR } from '@/lib/phone'
import { EVENT_PAST_ERROR, isEventPast } from '@/lib/event-past'
import { getMemberAccess, MEMBERS_ONLY_ERROR } from '@/lib/members-only'
import { isYearAllowed, yearRestrictedError } from '@/lib/event-years'
import { audienceProblem, isAudienceRestricted } from '@/lib/event-audience'

const resend = new Resend(process.env.RESEND_API_KEY)
const FROM = 'Alata Investment Club <noreply@alatainvestmentclub.com>'

function buildConfirmationHtml(eventTitle: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f9f9f9;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0"
             style="background:#fff;border:1px solid #e5e5e5;border-radius:4px;overflow:hidden;">
        <tr>
          <td style="background:#1a4a3a;padding:24px 32px;">
            <p style="margin:0;font-size:11px;color:#a8c5b8;letter-spacing:2px;text-transform:uppercase;">Alata Investment Club</p>
            <h1 style="margin:6px 0 0;font-size:20px;color:#ffffff;font-weight:700;">${eventTitle}</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:32px;">
            <p style="margin:0 0 16px;font-size:15px;color:#1a1a1a;line-height:1.6;">
              Thank you for registering. We have received your application and will send you all the details shortly.
            </p>
            <p style="margin:0;font-size:14px;color:#555;">The Alata Investment Club Team</p>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 32px;background:#f4f7f4;border-top:1px solid #e5e5e5;">
            <p style="margin:0;font-size:11px;color:#888;">
              Alata Investment Club &bull; alatainvestmentclub.com
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

const serviceClient = () =>
  createSupabaseAdmin(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

// POST /api/event-registrations — public, no auth required
export async function POST(req: NextRequest) {
  try {
    const {
      event_id,
      nome,
      cognome,
      email,
      telefono,
      anno_di_studio,
      motivazione,
      questions_for_panelists,
    } = await req.json()

    if (!event_id || !nome || !cognome || !email || !anno_di_studio) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const phone = normalizePhone(telefono)
    if (!phone) return NextResponse.json({ error: PHONE_ERROR }, { status: 400 })

    const supabase = serviceClient()

    const { data: eventRowForValidation, error: eventFetchErr } = await supabase
      .from('upcoming_events')
      .select('*') // allowed_years may not exist yet: * never fails on a missing column
      .eq('id', event_id)
      .single()

    if (eventFetchErr) {
      return NextResponse.json({ error: 'Event not found' }, { status: 400 })
    }

    if (isEventPast(eventRowForValidation.date, eventRowForValidation.status)) {
      return NextResponse.json({ error: EVENT_PAST_ERROR, code: 'event_past' }, { status: 410 })
    }

    if (eventRowForValidation.members_only) {
      const access = await getMemberAccess()
      if (!access.active) {
        return NextResponse.json(
          { error: MEMBERS_ONLY_ERROR, code: 'members_only', authenticated: access.authenticated },
          { status: access.authenticated ? 403 : 401 },
        )
      }
    }

    // Events reserved to a group: only an active member of it, signing up themselves.
    if (isAudienceRestricted(eventRowForValidation)) {
      const viewer = await getMemberAccess()
      const problem = audienceProblem(eventRowForValidation, viewer, [email])
      if (problem) return NextResponse.json(problem, { status: viewer.authenticated ? 403 : 401 })
    }

    // Events reserved to some years of study: checked on the year declared in the form,
    // so it also covers people without an account.
    if (!isYearAllowed(eventRowForValidation.allowed_years, anno_di_studio)) {
      return NextResponse.json(
        { error: yearRestrictedError(eventRowForValidation.allowed_years), code: 'year_restricted' },
        { status: 403 },
      )
    }

    if (eventRowForValidation.registration_field === 'motivation' && !motivazione?.trim()) {
      return NextResponse.json({ error: 'Motivation is required' }, { status: 400 })
    }
    if (eventRowForValidation.registration_field === 'panelists' && !questions_for_panelists?.trim()) {
      return NextResponse.json({ error: 'Questions for panelists is required' }, { status: 400 })
    }

    // Capacity check + insert in one transaction (row lock on the event), so two
    // simultaneous sign-ups can never both take the last seat.
    const { error } = await supabase.rpc('register_event_seats', {
      p_event_id: event_id,
      p_rows: [{
        nome,
        cognome,
        email,
        telefono: phone,
        anno_di_studio,
        motivazione: motivazione ?? null,
        questions_for_panelists: questions_for_panelists ?? null,
      }],
    })

    if (error) {
      if (isEventFullError(error)) {
        return NextResponse.json({ error: 'This event is sold out.', code: 'event_full' }, { status: 409 })
      }
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    // CRM: keep the contact (with phone) in crm_customers — failure must not affect the response
    try {
      const { error: crmError } = await supabase.from('crm_customers').insert({
        name: `${nome} ${cognome}`.trim(), email, phone, type: 'event',
        reference: (eventRowForValidation.title ?? '').slice(0, 255), amount: 0,
        purchased_at: new Date().toISOString(),
      })
      if (crmError) console.error('crm_customers insert failed:', crmError.message)
    } catch (crmErr) {
      console.error('crm_customers insert failed:', crmErr)
    }

    // Send confirmation email — failure must not affect the response
    try {
      const { data: eventRow } = await supabase
        .from('upcoming_events')
        .select('title')
        .eq('id', event_id)
        .single()

      const eventTitle = eventRow?.title ?? 'Event'
      const html = buildConfirmationHtml(eventTitle)

      const { error: sendErr } = await resend.emails.send({
        from: FROM,
        to: email,
        subject: `Registration Confirmed — ${eventTitle}`,
        html,
      })
      if (sendErr) {
        console.error('[email-failure]', JSON.stringify({ kind: 'event-registration', to: email, error: sendErr }))
      }
    } catch (emailErr) {
      console.error('Confirmation email failed:', emailErr)
    }

    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// GET /api/event-registrations?event_id=... — privileged or events team
export async function GET(req: NextRequest) {
  try {
    if (!(await requireTeamAccess('events'))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const event_id = req.nextUrl.searchParams.get('event_id')
    if (!event_id) {
      return NextResponse.json({ error: 'event_id required' }, { status: 400 })
    }

    const { data, error } = await serviceClient()
      .from('event_registrations')
      .select('*')
      .eq('event_id', event_id)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ data })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
