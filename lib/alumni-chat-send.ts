// Server-only: sends one Alumni Chat mail and says whether it left.

import { Resend } from 'resend'

const FROM = 'Alata Investment Club <noreply@alatainvestmentclub.com>'

export async function sendChatMail(to: string, mail: { subject: string; html: string }): Promise<boolean> {
  try {
    const sent = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: FROM, to, ...mail })
    if (sent.error) throw new Error(sent.error.message)
    return true
  } catch (err) {
    console.error('[alumni-chat] mail failed:', err)
    return false
  }
}
