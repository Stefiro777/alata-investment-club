// Alumni Chat: members book a 30-minute call with an alumnus. The rules live here;
// the monthly cap, the 48 hours and the one-booking-per-slot rule are enforced
// again by the database (book_alumni_chat), which is what two requests at once meet.

import { romeWallClockToUtc } from './membership.ts'

export const CALL_MINUTES = 30
export const NOTICE_HOURS = 48
export const MONTHLY_LIMIT = 2
/** How far ahead members can book. */
export const HORIZON_DAYS = 60
export const CONTEXT_MAX = 2000

export const MAX_FILES = 3
export const MAX_FILE_BYTES = 10 * 1024 * 1024
/** Extension → content type. The bucket accepts the same list. */
export const FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}
export const DOCUMENTS_BUCKET = 'alumni-chat'

export type AvailabilityRow = {
  type: 'weekly' | 'once'
  /** 0 = Sunday, for weekly rows. */
  day_of_week: number | null
  /** YYYY-MM-DD, for one-off rows. */
  date: string | null
  start_time: string
  end_time: string
}

export type Slot = { startsAt: string; date: string; time: string }

const pad = (n: number) => String(n).padStart(2, '0')
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

const romeDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' })

/** "Tue, 12 January 2027, 18:30" in Rome time. */
export function formatCall(startsAt: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(startsAt))
}

/** Free 30-minute starts: at least 48 hours away, within the horizon, not taken. */
export function openSlots(rows: AvailabilityRow[], taken: string[], now: Date = new Date()): Slot[] {
  const from = now.getTime() + NOTICE_HOURS * 3_600_000
  const to = now.getTime() + HORIZON_DAYS * 86_400_000
  const busy = new Set(taken.map(t => new Date(t).getTime()))
  const found = new Map<number, Slot>()
  const today = new Date(`${romeDay.format(now)}T00:00:00Z`)
  for (let i = 0; i <= HORIZON_DAYS; i++) {
    const day = new Date(today.getTime() + i * 86_400_000)
    const date = day.toISOString().slice(0, 10)
    for (const row of rows) {
      if (row.type === 'weekly' ? row.day_of_week !== day.getUTCDay() : row.date !== date) continue
      for (let m = minutes(row.start_time); m + CALL_MINUTES <= minutes(row.end_time); m += CALL_MINUTES) {
        const at = romeWallClockToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), Math.floor(m / 60), m % 60, 0)
        const ms = at.getTime()
        if (ms < from || ms > to || busy.has(ms)) continue
        found.set(ms, { startsAt: at.toISOString(), date, time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}` })
      }
    }
  }
  return [...found.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1])
}

/** A new availability window from the browser. Times start on the hour or half hour. */
export function parseAvailability(body: unknown, now: Date = new Date()): AvailabilityRow | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>
  const time = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):(00|30)$/.test(v) ? v : null)
  const start = time(b.start_time)
  const end = time(b.end_time)
  if (!start || !end) return { error: 'Times must be on the hour or half hour.' }
  if (minutes(end) - minutes(start) < CALL_MINUTES) return { error: 'The end must be at least 30 minutes after the start.' }
  if (b.type === 'weekly') {
    const day = Number(b.day_of_week)
    if (!Number.isInteger(day) || day < 0 || day > 6) return { error: 'Pick a day of the week.' }
    return { type: 'weekly', day_of_week: day, date: null, start_time: start, end_time: end }
  }
  if (b.type === 'once') {
    const date = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) && !Number.isNaN(Date.parse(b.date)) ? b.date : null
    if (!date || date < romeDay.format(now)) return { error: 'Pick a date from today on.' }
    return { type: 'once', day_of_week: null, date, start_time: start, end_time: end }
  }
  return { error: 'Choose weekly or a single date.' }
}

/** Only https links: the value ends up in a page and in an email. Empty clears it. */
export function parseMeetingLink(value: unknown): { link: string | null } | { error: string } {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text) return { link: null }
  try {
    const url = new URL(text)
    if (url.protocol === 'https:' && url.hostname.includes('.') && text.length <= 500) return { link: url.toString() }
  } catch { /* not a URL */ }
  return { error: 'Enter a full link starting with https://' }
}

/** Visible to members, and bookable only with a call link. */
export function isBookable(member: { role: string; membership_removed_at?: string | null }, profile: { visible: boolean; meeting_link: string | null } | null): boolean {
  return member.role === 'alumni' && !member.membership_removed_at && !!profile?.visible && !!profile.meeting_link
}

export type FileMeta = { name: string; size: number }

const extension = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

/** Why a document is refused, or null. */
export function fileError(file: FileMeta): string | null {
  if (!(extension(file.name) in FILE_TYPES)) return 'Allowed documents: PDF, Word, PowerPoint, JPG or PNG.'
  if (!(file.size > 0) || file.size > MAX_FILE_BYTES) return 'Each document can be up to 10 MB.'
  return null
}

export function contentTypeOf(name: string): string {
  return FILE_TYPES[extension(name)]
}

/** File name safe for a storage path. */
export function safeFileName(name: string): string {
  return name.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/\.{2,}/g, '.').slice(-80)
}

/** A path this member was given for an upload: their own folder, no traversal. */
export function isOwnDocumentPath(path: unknown, memberId: string): path is string {
  return typeof path === 'string' && path.startsWith(`${memberId}/`) && /^[^/]+\/[0-9a-f-]{36}-[A-Za-z0-9._-]+$/.test(path)
}

/** What the database function answers when it refuses a booking. */
export const BOOKING_ERRORS: Record<string, string> = {
  slot_taken: 'Someone has just booked that time. Pick another one.',
  monthly_limit: `You can book ${MONTHLY_LIMIT} calls a month.`,
  too_soon: `Calls must be booked at least ${NOTICE_HOURS} hours ahead.`,
}
