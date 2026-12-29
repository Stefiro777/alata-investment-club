import { Resend } from 'resend'
import { createServiceClient } from '@/lib/supabase-server'
import { DEFAULT_PRICE_CENTS, PHOTO_BUCKET } from '@/lib/mentorship'

const FROM = 'Alata Investment Club <noreply@alatainvestmentclub.com>'
const CONTACT = 'info@alatainvestmentclub.com'

type Db = ReturnType<typeof createServiceClient>

export type MentorRow = {
  id: string
  full_name: string
  role_title: string | null
  company: string | null
  linkedin_url: string | null
  photo_path: string | null
  active: boolean
  display_order: number
}

export async function mentorshipPrice(db: Db): Promise<number> {
  const { data } = await db.from('mentorship_settings').select('price_cents').maybeSingle()
  return data?.price_cents ?? DEFAULT_PRICE_CENTS
}

/** Photos are in a private bucket: each response carries links that expire after an hour. */
export async function withPhotoUrls(db: Db, mentors: MentorRow[]) {
  const paths = mentors.flatMap(m => (m.photo_path ? [m.photo_path] : []))
  const urls = new Map<string, string>()
  if (paths.length) {
    const { data } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 3600)
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl)
  }
  return mentors.map(m => ({ ...m, photo_url: m.photo_path ? urls.get(m.photo_path) ?? null : null }))
}

/** A short plain-text notice. A failure is logged and never undoes what was saved. */
export async function sendNotice(to: string, subject: string, text: string) {
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: FROM, to, replyTo: CONTACT, subject, text })
    if (error) console.error('[mentorship] email refused:', error.message)
  } catch (e) {
    console.error('[mentorship] email failed:', e)
  }
}
