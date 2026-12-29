// Membership year rule: every annual fee expires on 31 December (Europe/Rome,
// 23:59:59) of the year it is paid, whatever the month. A payment never shortens
// a later date already on the row.
//
// Free month: a new member (trial_eligible, set when they accept their invitation)
// gets one from their first visit to the dashboard. It never goes past 31/12.

export const MEMBERSHIP_TIMEZONE = 'Europe/Rome'

/** After the expiry the dashboard stays reachable for this many days. */
export const MEMBERSHIP_GRACE_DAYS = 15

// ── Who is an active member ──────────────────────────────────────────────────
// The only place that decides it: gate, card, verification, checkout, reminders
// and member benefits all go through these functions.

/** The club_members columns the rules below read: select * so none is left out. */
export type MembershipFields = {
  role: string | null
  membership_expires_at: string | null
  membership_removed_at?: string | null
  trial_eligible?: boolean | null
  trial_ends_at?: string | null
}

/**
 * The BoD never pays the fee: always active, never blocked, never asked to renew.
 * Only 'bod' ('director' pays like everybody else). It follows the current role,
 * so whoever leaves the BoD is back to their stored expiry date.
 */
export function isFeeExempt(member: Pick<MembershipFields, 'role'> | null | undefined): boolean {
  return member?.role === 'bod'
}

/** What the payment routes answer to an exempt member. */
export const FEE_EXEMPT_ERROR = 'Board of Directors members do not pay the membership fee.'

/** Shown instead of an expiry date to exempt members. */
export const FEE_EXEMPT_VALIDITY = 'While on the Board'

const after = (iso: string | null | undefined, now: Date) => !!iso && new Date(iso) > now

/** In the free month, without having paid yet. */
export function isOnTrial(member: MembershipFields | null | undefined, now: Date = new Date()): boolean {
  if (!member || isFeeExempt(member) || member.membership_removed_at) return false
  return after(member.trial_ends_at, now) && !after(member.membership_expires_at, now)
}

/** The date the member is covered until: the fee or the free month, whichever ends later. */
export function membershipValidUntil(member: Pick<MembershipFields, 'membership_expires_at' | 'trial_ends_at'>): string | null {
  const dates = [member.membership_expires_at, member.trial_ends_at].filter((d): d is string => !!d)
  return dates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? null
}

/** Active = exempt from the fee, or not removed and paid or in the free month. */
export function isMembershipActive(member: MembershipFields | null | undefined, now: Date = new Date()): boolean {
  if (!member) return false
  if (isFeeExempt(member)) return true
  if (member.membership_removed_at) return false
  return after(member.membership_expires_at, now) || after(member.trial_ends_at, now)
}

/** What the dashboard does with a member outside its home and the membership page. */
export type MembershipGate = 'open' | 'removed' | 'never_paid' | 'expired'

export function membershipGate(member: MembershipFields, now: Date = new Date()): MembershipGate {
  if (isFeeExempt(member)) return 'open'
  if (member.membership_removed_at) return 'removed'
  // Alumni give their time (Alumni Chat): the fee never locks them out of the area.
  if (member.role === 'alumni') return 'open'
  if (after(member.trial_ends_at, now)) return 'open'
  // No grace after the free month: whoever never paid is sent to the payment page.
  if (!member.membership_expires_at) return 'never_paid'
  const graceEndsAt = new Date(member.membership_expires_at).getTime() + MEMBERSHIP_GRACE_DAYS * 86_400_000
  return graceEndsAt < now.getTime() ? 'expired' : 'open'
}

type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number }

function zonedParts(utcMs: number): ZonedParts {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: MEMBERSHIP_TIMEZONE,
    hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  })
  const out: Record<string, number> = {}
  for (const p of fmt.formatToParts(new Date(utcMs))) {
    if (p.type !== 'literal') out[p.type] = parseInt(p.value, 10)
  }
  return { year: out.year, month: out.month, day: out.day, hour: out.hour, minute: out.minute, second: out.second }
}

/** UTC instant of a wall-clock time in Europe/Rome. */
export function romeWallClockToUtc(year: number, month: number, day: number, hour: number, minute: number, second: number): Date {
  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second)
  // Offset of Rome at (roughly) that instant; re-evaluated once to settle on DST edges.
  let guess = asUtc
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(guess)
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
    guess = asUtc - (shown - guess)
  }
  return new Date(guess)
}

/** Expiry (31/12 23:59:59 Europe/Rome) for a fee paid at `paidAt`. */
export function computeMembershipExpiry(paidAt: Date = new Date()): Date {
  return romeWallClockToUtc(zonedParts(paidAt.getTime()).year, 12, 31, 23, 59, 59)
}

/** What to store after a payment: never earlier than the date already there. */
export function expiryAfterPayment(current: string | null | undefined, paidAt: Date = new Date()): Date {
  const next = computeMembershipExpiry(paidAt)
  return current && new Date(current) > next ? new Date(current) : next
}

/** A payment now would add nothing: the year is already paid. */
export function isAlreadyPaid(current: string | null | undefined, now: Date = new Date()): boolean {
  return !!current && new Date(current) >= computeMembershipExpiry(now)
}

export const ALREADY_PAID_ERROR = 'Your membership is already paid for this year. Renewals for next year open on 1 January.'

// ── Free month ───────────────────────────────────────────────────────────────

/** End of a free month starting at `start`: same day next month (Rome), never past 31/12. */
export function trialEnd(start: Date): Date {
  const p = zonedParts(start.getTime())
  if (p.month === 12) return computeMembershipExpiry(start)
  const day = Math.min(p.day, new Date(Date.UTC(p.year, p.month + 1, 0)).getUTCDate())
  return romeWallClockToUtc(p.year, p.month + 1, day, p.hour, p.minute, p.second)
}

/** The free month starts once: eligible, never started, not paid, not exempt, not removed. */
export function needsTrialStart(member: MembershipFields, now: Date = new Date()): boolean {
  return !!member.trial_eligible && !member.trial_ends_at && !isFeeExempt(member)
    && !member.membership_removed_at && !after(member.membership_expires_at, now)
}

/** Calendar days in Rome between two instants. */
function romeDaysBetween(from: Date, to: Date): number {
  const day = (d: Date) => { const p = zonedParts(d.getTime()); return Date.UTC(p.year, p.month - 1, p.day) }
  return Math.round((day(to) - day(from)) / 86_400_000)
}

/** Which trial reminder is due today: 7 (a week before) or 1 (the day before); each once. */
export function trialReminderStage(
  member: MembershipFields & { trial_reminder_sent?: number | null },
  now: Date = new Date(),
): 7 | 1 | null {
  if (!isOnTrial(member, now)) return null
  const days = romeDaysBetween(now, new Date(member.trial_ends_at!))
  const stage = days <= 1 ? 1 : days <= 7 ? 7 : null
  if (stage === null) return null
  return member.trial_reminder_sent != null && member.trial_reminder_sent <= stage ? null : stage
}
