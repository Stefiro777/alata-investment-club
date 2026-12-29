// The one mail of Alumni Chat: to the alumnus, when a member books. Nothing goes
// to the member. Pure builder, so it is tested without sending anything.

import { esc } from './application-emails.ts'
import { formatCall } from './alumni-chat.ts'

export type BookingMail = {
  alumnusName: string
  member: { name: string; role: string; course: string | null; email: string; linkedin: string | null }
  startsAt: string
  link: string
  context: string
  /** url opens the protected page: the reader has to be signed in. */
  documents: { name: string; url: string }[]
}

const anchor = (url: string, label: string) =>
  /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" style="color:#1a4a3a;">${esc(label)}</a>` : esc(label)

export function alumniBookingEmail(b: BookingMail): { subject: string; html: string } {
  const when = `${formatCall(b.startsAt)} (Europe/Rome)`
  const rows: [string, string | null][] = [
    ['Name', esc(b.member.name)],
    ['Role', esc(b.member.role)],
    ['Course / position', b.member.course ? esc(b.member.course) : null],
    ['Email', esc(b.member.email)],
    ['LinkedIn', b.member.linkedin ? anchor(b.member.linkedin, b.member.linkedin) : null],
    ['When', esc(when)],
    ['Call link', anchor(b.link, b.link)],
    ['Context', `<span style="white-space:pre-wrap;">${esc(b.context)}</span>`],
    ['Documents', b.documents.length ? b.documents.map(d => anchor(d.url, d.name)).join('<br>') : null],
  ]
  const table = rows.filter(r => r[1]).map(([label, value]) => `<tr>
<td style="padding:9px 12px 9px 0;font-size:12px;color:#1a4a3a;font-weight:700;width:130px;vertical-align:top;border-bottom:1px solid #e5e1d6;">${label}</td>
<td style="padding:9px 0;font-size:13px;vertical-align:top;border-bottom:1px solid #e5e1d6;">${value}</td></tr>`).join('')

  return {
    subject: `Alumni Chat: ${b.member.name}, ${formatCall(b.startsAt)}`,
    html: `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px;background:#f5f1e8;font-family:Arial,sans-serif;color:#1a1a1a;">
<div style="max-width:600px;margin:0 auto;background:#ffffff;padding:28px 32px;border:1px solid #e5e1d6;">
<p style="margin:0 0 14px;font-size:14px;">Dear ${esc(b.alumnusName)}, a member has booked a 30-minute call with you.</p>
<table width="100%" cellpadding="0" cellspacing="0">${table}</table>
${b.documents.length ? '<p style="margin:14px 0 0;font-size:12px;color:#666;">Sign in to the member area to open the documents.</p>' : ''}
<p style="margin:18px 0 0;font-size:11px;color:#888;">Alata Investment Club &bull; alatainvestmentclub.com</p>
</div></body></html>`,
  }
}
