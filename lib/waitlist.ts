// Applications waiting list: the rules and the email, with no I/O (covered by tests).
import { parseMemberRequest } from './member-request.ts'

/** Reopening within this window resumes the same opening, so a switch flipped twice mails nobody twice. */
export const REOPEN_WINDOW_MS = 7 * 24 * 3_600_000
/** Resend accepts at most 100 emails per batch call. */
export const BATCH_SIZE = 100
/** Default daily cap: leaves room on Resend for the transactional emails. Override with WAITLIST_DAILY_CAP. */
export const DEFAULT_DAILY_CAP = 60
/** Entries are deleted after this many months (see the privacy policy). */
export const RETENTION_MONTHS = 24

export function dailyCap(raw: string | undefined): number {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_DAILY_CAP
}

export function reusesOpening(openedAt: string | null | undefined, now: number): boolean {
  return !!openedAt && now - new Date(openedAt).getTime() < REOPEN_WINDOW_MS
}

/** A row of application_waitlist: the answers of a Member request, plus consent. */
export type Signup = {
  name: string
  email: string
  first_name: string
  last_name: string
  phone: string
  degree_programme: string
  motivation: string
}

export function parseSignup(body: Record<string, unknown>): Signup | { error: string } {
  const request = parseMemberRequest(body)
  if ('error' in request) return request
  if (body.consent !== true) return { error: 'Please accept the privacy policy to join the waiting list.' }
  return {
    name: `${request.nome} ${request.cognome}`.replace(/\s+/g, ' ').slice(0, 150),
    email: request.email.toLowerCase(),
    first_name: request.nome,
    last_name: request.cognome,
    phone: request.telephone_number,
    degree_programme: request.degree_programme,
    motivation: request.motivazione,
  }
}

/**
 * What to do with a batch Resend refused:
 *   requeue  nothing was sent (rate or quota limit): back to pending
 *   retry    outcome not known: retried later with the same idempotency key
 *   unknown  the key was already used with other recipients: never resent
 *   failed   the request itself is wrong
 */
export function batchFailure(errorName: string): 'requeue' | 'retry' | 'unknown' | 'failed' {
  if (['rate_limit_exceeded', 'daily_quota_exceeded', 'monthly_quota_exceeded'].includes(errorName)) return 'requeue'
  if (['application_error', 'internal_server_error', 'concurrent_idempotent_requests'].includes(errorName)) return 'retry'
  if (errorName === 'invalid_idempotent_request') return 'unknown'
  return 'failed'
}

const esc = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function openingEmail(p: { name: string; token: string; siteUrl: string }) {
  const first = p.name.split(' ')[0]
  const apply = `${p.siteUrl}/join-us#apply-member`
  const leave = `${p.siteUrl}/waitlist/unsubscribe?token=${p.token}`
  const oneClick = `${p.siteUrl}/api/waitlist/unsubscribe?token=${p.token}`
  const subject = 'Applications are open — Alata Investment Club'
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:32px 16px;background:#f5f1e8;font-family:Arial,sans-serif;color:#0b1d16;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e1d6;">
    <div style="background:#1a4a3a;padding:26px 32px;color:#ffffff;">
      <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#a8c5b8;">Alata Investment Club</p>
      <h1 style="margin:8px 0 0;font-size:22px;">Applications are open</h1>
    </div>
    <div style="padding:28px 32px;font-size:14px;line-height:1.65;">
      <p style="margin:0 0 12px;">Hi ${esc(first)},</p>
      <p style="margin:0 0 20px;">you asked us to tell you when applications reopen: they are open now.</p>
      <p style="margin:0;"><a href="${apply}" style="display:inline-block;background:#1a4a3a;color:#ffffff;text-decoration:none;padding:13px 28px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;">Apply now</a></p>
    </div>
    <div style="padding:18px 32px;background:#f4f7f4;border-top:1px solid #e5e1d6;font-size:11px;line-height:1.6;color:#777;">
      You receive this email because you joined the waiting list on alatainvestmentclub.com.
      <a href="${leave}" style="color:#1a4a3a;">Leave the waiting list</a>.
    </div>
  </div>
</body>
</html>`
  const text = `Hi ${first},\n\nyou asked us to tell you when applications reopen: they are open now.\nApply: ${apply}\n\nLeave the waiting list: ${leave}`
  const headers = { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
  return { subject, html, text, headers }
}
