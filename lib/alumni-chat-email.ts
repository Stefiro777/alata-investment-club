// The mails of Alumni Chat: on booking, the details to the alumnus and a
// confirmation to the member; on cancellation, one to each. Pure builders, so they
// are tested without sending anything.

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

type Row = [string, string | null]

const AREA = 'https://alatainvestmentclub.com/dashboard/alumni-chat'

const anchor = (url: string, label: string) =>
  /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" style="color:#1a4a3a;">${esc(label)}</a>` : esc(label)

const when = (startsAt: string): Row => ['When', esc(`${formatCall(startsAt)} (Europe/Rome)`)]
const multiline = (text: string) => `<span style="white-space:pre-wrap;">${esc(text)}</span>`

/** The shared frame: a first line, a table of details, an optional last line. */
function page(intro: string, rows: Row[], note = ''): string {
  const table = rows.filter(r => r[1]).map(([label, value]) => `<tr>
<td style="padding:9px 12px 9px 0;font-size:12px;color:#1a4a3a;font-weight:700;width:130px;vertical-align:top;border-bottom:1px solid #e5e1d6;">${label}</td>
<td style="padding:9px 0;font-size:13px;vertical-align:top;border-bottom:1px solid #e5e1d6;">${value}</td></tr>`).join('')
  return `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px;background:#f5f1e8;font-family:Arial,sans-serif;color:#1a1a1a;">
<div style="max-width:600px;margin:0 auto;background:#ffffff;padding:28px 32px;border:1px solid #e5e1d6;">
<p style="margin:0 0 14px;font-size:14px;">${intro}</p>
<table width="100%" cellpadding="0" cellspacing="0">${table}</table>
${note ? `<p style="margin:14px 0 0;font-size:12px;color:#666;">${note}</p>` : ''}
<p style="margin:18px 0 0;font-size:11px;color:#888;">Alata Investment Club &bull; alatainvestmentclub.com</p>
</div></body></html>`
}

export function alumniBookingEmail(b: BookingMail): { subject: string; html: string } {
  return {
    subject: `Alumni Chat: ${b.member.name}, ${formatCall(b.startsAt)}`,
    html: page(`Dear ${esc(b.alumnusName)}, a member has booked a one-hour call with you.`, [
      ['Name', esc(b.member.name)],
      ['Role', esc(b.member.role)],
      ['Course / position', b.member.course ? esc(b.member.course) : null],
      ['Email', esc(b.member.email)],
      ['LinkedIn', b.member.linkedin ? anchor(b.member.linkedin, b.member.linkedin) : null],
      when(b.startsAt),
      ['Call link', anchor(b.link, b.link)],
      ['Context', multiline(b.context)],
      ['Documents', b.documents.length ? b.documents.map(d => anchor(d.url, d.name)).join('<br>') : null],
    ], b.documents.length ? 'Sign in to the member area to open the documents.' : ''),
  }
}

export function memberBookingEmail(b: { memberName: string; alumnusName: string; startsAt: string; link: string; context: string }): { subject: string; html: string } {
  return {
    subject: `Your call with ${b.alumnusName}, ${formatCall(b.startsAt)}`,
    html: page(`Dear ${esc(b.memberName)}, your one-hour call is booked.`, [
      ['Alumnus', esc(b.alumnusName)],
      when(b.startsAt),
      ['Call link', anchor(b.link, b.link)],
      ['Context', multiline(b.context)],
    ], `If you cannot make it, cancel from ${anchor(AREA, 'Alumni Chat')} in the member area.`),
  }
}

/** To the alumnus or to the member: `otherName` is who the call was with. */
export function cancellationEmail(c: { to: string; otherName: string; startsAt: string; cancelledBy: string }): { subject: string; html: string } {
  return {
    subject: `Cancelled: Alumni Chat with ${c.otherName}, ${formatCall(c.startsAt)}`,
    html: page(`Dear ${esc(c.to)}, this call has been cancelled. It will not take place.`, [
      ['With', esc(c.otherName)],
      when(c.startsAt),
      ['Cancelled by', esc(c.cancelledBy)],
    ]),
  }
}
