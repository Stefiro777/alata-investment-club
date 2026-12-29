import { Resend } from 'resend'
import { createServiceClient } from '@/lib/supabase-server'
import { BATCH_SIZE, batchFailure, dailyCap, openingEmail, reusesOpening } from '@/lib/waitlist'

const FROM = 'Alata Investment Club <noreply@alatainvestmentclub.com>'
const CONTACT = 'info@alatainvestmentclub.com'
const STALE_MS = 10 * 60_000
// Resend keeps idempotency keys for 24 hours: past that a resend could duplicate.
const KEY_LIFETIME_MS = 23 * 3_600_000
const TIME_BUDGET_MS = 45_000

type Db = ReturnType<typeof createServiceClient>
type Claim = { waitlist_id: string; batch_key: string }

/**
 * Creates (or resumes) the current opening and queues one email per person on
 * the list. The primary key (opening, person) is what makes a second send
 * impossible. Returns the number of emails still to be sent.
 */
export async function queueOpening(db: Db): Promise<number> {
  const { data: last, error: lastError } = await db
    .from('application_openings').select('id, opened_at').order('opened_at', { ascending: false }).limit(1).maybeSingle()
  if (lastError) throw new Error(lastError.message)

  let openingId = last && reusesOpening(last.opened_at, Date.now()) ? (last.id as string) : null
  if (!openingId) {
    const { data: label } = await db.from('settings').select('value').eq('key', 'applications_intake_label').maybeSingle()
    const { data, error } = await db.from('application_openings').insert({ intake_label: label?.value ?? null }).select('id').single()
    if (error) throw new Error(error.message)
    openingId = data.id as string
  }

  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('application_waitlist').select('id').order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    if (!data?.length) break
    const { error: queueError } = await db.from('application_waitlist_sends').upsert(
      data.map(w => ({ opening_id: openingId, waitlist_id: w.id })),
      { onConflict: 'opening_id,waitlist_id', ignoreDuplicates: true },
    )
    if (queueError) throw new Error(queueError.message)
    if (data.length < 1000) break
  }

  const { count } = await db.from('application_waitlist_sends')
    .select('*', { count: 'exact', head: true }).eq('opening_id', openingId).eq('status', 'pending')
  return count ?? 0
}

/** Sends one claimed batch. Returns false when the run must stop. */
async function sendBatch(db: Db, resend: Resend, openingId: string, batchKey: string, ids: string[]): Promise<boolean> {
  const set = (rows: string[], patch: Record<string, unknown>) =>
    rows.length
      ? db.from('application_waitlist_sends').update(patch).eq('opening_id', openingId).in('waitlist_id', rows)
      : null

  const { data: people, error: readError } = await db
    .from('application_waitlist').select('id, name, email, unsubscribe_token').in('id', ids).order('id')
  if (readError || !people) return false

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://alatainvestmentclub.com'
  const { data, error } = await resend.batch.send(
    people.map(p => ({ from: FROM, to: p.email, replyTo: CONTACT, ...openingEmail({ name: p.name, token: p.unsubscribe_token, siteUrl }) })),
    { idempotencyKey: `waitlist/${batchKey}`, batchValidation: 'permissive' },
  )
  const sentIds = people.map(p => p.id as string)

  if (error) {
    console.error('[waitlist] batch refused:', error.name, error.message)
    const outcome = batchFailure(error.name)
    if (outcome === 'requeue') await set(sentIds, { status: 'pending', batch_key: null, claimed_at: null })
    else if (outcome !== 'retry') await set(sentIds, { status: outcome, error: error.message })
    return outcome === 'unknown'
  }

  const rejected = new Map((data?.errors ?? []).map(e => [e.index, e.message]))
  await set(sentIds.filter((_, i) => !rejected.has(i)), { status: 'sent', sent_at: new Date().toISOString(), error: null })
  for (const [index, message] of rejected) await set([sentIds[index]], { status: 'failed', error: message })
  return true
}

/**
 * Sends what is queued for the current opening, up to the daily cap. Run right
 * after the Board opens applications and then once a day by the cron. Does
 * nothing while applications are closed.
 */
export async function drainWaitlist() {
  const db = createServiceClient()
  const { data: setting } = await db.from('settings').select('value').eq('key', 'applications_open').maybeSingle()
  if (setting?.value !== 'true') return { skipped: 'applications are closed' }
  const { data: opening } = await db
    .from('application_openings').select('id').order('opened_at', { ascending: false }).limit(1).maybeSingle()
  if (!opening) return { skipped: 'no opening' }

  const resend = new Resend(process.env.RESEND_API_KEY)
  const started = Date.now()
  const table = () => db.from('application_waitlist_sends')

  await table().update({ status: 'unknown', error: 'Outcome not confirmed within 23 hours' })
    .eq('opening_id', opening.id).eq('status', 'sending').lt('claimed_at', new Date(started - KEY_LIFETIME_MS).toISOString())

  // Batches interrupted half way: same recipients, same key, so Resend sends them once.
  const { data: stale } = await table().select('waitlist_id, batch_key')
    .eq('opening_id', opening.id).eq('status', 'sending').lt('claimed_at', new Date(started - STALE_MS).toISOString())
  const batches = new Map<string, string[]>()
  for (const row of (stale ?? []) as Claim[]) batches.set(row.batch_key, [...(batches.get(row.batch_key) ?? []), row.waitlist_id])
  for (const [key, ids] of batches) {
    if (!(await sendBatch(db, resend, opening.id, key, ids))) return { stopped: true }
  }

  const midnight = new Date(); midnight.setUTCHours(0, 0, 0, 0)
  const { count: today } = await table().select('*', { count: 'exact', head: true }).gte('sent_at', midnight.toISOString())
  let remaining = dailyCap(process.env.WAITLIST_DAILY_CAP) - (today ?? 0)
  let claimed = 0

  while (remaining > 0 && Date.now() - started < TIME_BUDGET_MS) {
    const { data, error } = await db.rpc('claim_waitlist_sends', { p_opening: opening.id, p_limit: Math.min(remaining, BATCH_SIZE) })
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as Claim[]
    if (rows.length === 0) break
    claimed += rows.length
    remaining -= rows.length
    if (!(await sendBatch(db, resend, opening.id, rows[0].batch_key, rows.map(r => r.waitlist_id)))) break
    await new Promise(resolve => setTimeout(resolve, 300))
  }
  return { processed: claimed }
}
