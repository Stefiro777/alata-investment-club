import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { NextRequest, NextResponse } from 'next/server'
import { isFeeExempt, trialReminderStage } from '@/lib/membership'

const resend = new Resend(process.env.RESEND_API_KEY)
const FROM   = 'Alata Investment Club <noreply@alatainvestmentclub.com>'
const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://alatainvestmentclub.com'

function supabase() {
  return createSupabaseAdmin(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' })

function buildEmail(title: string, name: string, text: string, button: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="580" cellpadding="0" cellspacing="0"
             style="background:#ffffff;border:1px solid #e5e7eb;overflow:hidden;">
        <tr>
          <td style="background:#1a4a3a;padding:28px 32px;">
            <p style="margin:0 0 6px;font-size:11px;color:#7ecba3;letter-spacing:2px;text-transform:uppercase;">
              Alata Investment Club
            </p>
            <h1 style="margin:0;font-size:20px;color:#ffffff;font-weight:700;letter-spacing:-0.3px;">
              ${title}
            </h1>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px;font-size:14px;color:#374151;line-height:1.7;">
            <p style="margin:0 0 16px;">Hi <strong>${name}</strong>,</p>
            <p style="margin:0 0 16px;">${text}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:0 32px 32px;text-align:center;">
            <a href="${BASE_URL}/dashboard/membership"
               style="display:inline-block;background:#1a4a3a;color:#ffffff;
                      font-size:12px;font-weight:700;text-transform:uppercase;
                      letter-spacing:1.5px;padding:14px 32px;text-decoration:none;">
              ${button} →
            </a>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
            <p style="margin:0;font-size:11px;color:#9ca3af;">
              Automatic notice · Alata Investment Club · alatainvestmentclub.com
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

const DAY_MS = 24 * 60 * 60 * 1000
const REMINDER_WINDOW_DAYS = 31 // reminders start 31 days before the expiry (1 December for 31/12)
const REMINDER_SPREAD_DAYS = 24 // ...and are spread over the first 24 of those days (1-24 December)

/** Small stable hash of a member id, used to spread reminders over days. */
function hashId(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h
}

export async function GET(req: NextRequest) {
  const auth   = req.headers.get('authorization') ?? ''
  const secret = process.env.CRON_SECRET
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const db = supabase()

  // Everybody's membership now expires on the same day (31/12), so a single
  // "7 days before" reminder would mail every member at once. Instead each
  // member gets ONE reminder on a day spread over the first REMINDER_SPREAD_DAYS
  // days of the REMINDER_WINDOW_DAYS before their expiry (i.e. from 1 December),
  // picked deterministically from the member id.
  const now = Date.now()
  const { data: members, error } = await db
    .from('club_members')
    .select('id, full_name, email, role, membership_expires_at, membership_reminder_sent_for')
    .gte('membership_expires_at', new Date(now).toISOString())
    .lte('membership_expires_at', new Date(now + REMINDER_WINDOW_DAYS * DAY_MS).toISOString())
    .not('email', 'is', null)
    .is('membership_removed_at', null) // removed members get no reminders

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const due = (members ?? []).filter(m => {
    if (!m.email || !m.membership_expires_at) return false
    if (isFeeExempt(m)) return false // no fee, no renewal reminder
    // Already reminded for this very expiry date.
    if (m.membership_reminder_sent_for &&
        new Date(m.membership_reminder_sent_for).getTime() === new Date(m.membership_expires_at).getTime()) return false
    const windowStart = new Date(m.membership_expires_at).getTime() - REMINDER_WINDOW_DAYS * DAY_MS
    const scheduledAt = windowStart + (hashId(m.id) % REMINDER_SPREAD_DAYS) * DAY_MS
    return now >= scheduledAt
  })

  let sent = 0
  for (const m of due) {
    try {
      await resend.emails.send({
        from:    FROM,
        to:      m.email!,
        subject: 'Your Alata membership is about to expire',
        html:    buildEmail(
          'Your membership is about to expire', m.full_name ?? 'Member',
          `Your Alata Investment Club membership expires on <strong>${longDate(m.membership_expires_at!)}</strong>. Renewals for next year open on 1 January.`,
          'Your membership',
        ),
      })
      await db.from('club_members')
        .update({ membership_reminder_sent_for: m.membership_expires_at })
        .eq('id', m.id)
      sent++
    } catch (err) {
      console.error('membership-reminder send error:', m.email, err)
    }
    await new Promise(resolve => setTimeout(resolve, 600)) // stay under Resend's rate limit
  }

  // Free month: one reminder a week before the end and one the day before.
  // Before the trial SQL the column does not exist: the query errors and is skipped.
  const { data: trials, error: trialError } = await db
    .from('club_members')
    .select('*')
    .gt('trial_ends_at', new Date(now).toISOString())
    .not('email', 'is', null)
  if (trialError) console.error('membership-reminder trial query:', trialError.message)

  let trialSent = 0
  for (const m of trials ?? []) {
    const stage = trialReminderStage(m, new Date(now))
    if (!stage) continue
    try {
      const { error: sendError } = await resend.emails.send({
        from:    FROM,
        to:      m.email,
        subject: stage === 1 ? 'Your free month ends tomorrow' : 'Your free month is about to end',
        html:    buildEmail(
          'Your free month is about to end', m.full_name ?? 'Member',
          `Your free month ends on <strong>${longDate(m.trial_ends_at)}</strong>. Pay the annual fee to stay a member without interruption.`,
          'Pay the fee',
        ),
      })
      if (sendError) throw new Error(sendError.message)
      await db.from('club_members').update({ trial_reminder_sent: stage }).eq('id', m.id)
      trialSent++
    } catch (err) {
      console.error('membership-reminder trial send error:', m.email, err)
    }
    await new Promise(resolve => setTimeout(resolve, 600))
  }

  return NextResponse.json({ sent, due: due.length, inWindow: (members ?? []).length, trialSent })
}
