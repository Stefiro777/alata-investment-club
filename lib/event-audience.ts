/**
 * Who may sign up for an event (upcoming_events.audience / audience_mode /
 * audience_open_at). No audience = everyone.
 *
 * 'exclusive' — only the chosen groups, always.
 * 'priority'  — only the chosen groups until audience_open_at, then everyone.
 *
 * A group counts only for an active member (lib/membership.ts), and only for
 * their own sign-up. No I/O here: the routes pass what they know about the person.
 */

export const AUDIENCE_OPTIONS = [
  { value: 'member', label: 'Finance' },
  { value: 'engineering', label: 'Engineering' },
  { value: 'legal', label: 'Legal' },
  { value: 'operative', label: 'Operating team' },
  { value: 'alumni', label: 'Alumni' },
] as const

export type AudienceGroup = (typeof AUDIENCE_OPTIONS)[number]['value']

const OPERATIVE_ROLES: readonly string[] = ['lab', 'media', 'events', 'career', 'director', 'bod']

export function audienceGroupOf(role: string | null | undefined): AudienceGroup | null {
  if (!role) return null
  if (OPERATIVE_ROLES.includes(role)) return 'operative'
  return AUDIENCE_OPTIONS.find(o => o.value === role)?.value ?? null
}

/** Keeps only known groups; null when nothing is left (= open to everyone). */
export function cleanAudience(input: unknown): AudienceGroup[] | null {
  if (!Array.isArray(input)) return null
  const groups = AUDIENCE_OPTIONS.map(o => o.value).filter(v => input.includes(v))
  return groups.length > 0 ? groups : null
}

export type AudienceFields = {
  audience?: readonly string[] | null
  audience_mode?: string | null
  audience_open_at?: string | null
}

/** True while only the chosen groups can sign up. A priority with no date stays closed. */
export function isAudienceRestricted(ev: AudienceFields, now: Date = new Date()): boolean {
  if (!ev.audience?.length) return false
  if (ev.audience_mode !== 'priority' || !ev.audience_open_at) return true
  return !(new Date(ev.audience_open_at).getTime() <= now.getTime())
}

export type AudienceViewer = { active: boolean; role?: string | null; email?: string | null }

export function audienceAllows(ev: AudienceFields, viewer: AudienceViewer, now: Date = new Date()): boolean {
  if (!isAudienceRestricted(ev, now)) return true
  const group = audienceGroupOf(viewer.role)
  return viewer.active && !!group && !!ev.audience?.includes(group)
}

export function audienceLabels(audience: readonly string[] | null | undefined): string {
  return AUDIENCE_OPTIONS.filter(o => audience?.includes(o.value)).map(o => o.label).join(', ')
}

const openDate = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Short badge for the event pages; null when the event is open to everyone. */
export function audienceBadge(ev: AudienceFields, now: Date = new Date()): string | null {
  if (!isAudienceRestricted(ev, now)) return null
  if (ev.audience_mode === 'priority' && ev.audience_open_at) {
    return `Priority: ${audienceLabels(ev.audience)} until ${openDate(ev.audience_open_at)}`
  }
  return `Reserved: ${audienceLabels(ev.audience)}`
}

export function audienceError(ev: AudienceFields): string {
  const groups = audienceLabels(ev.audience)
  return ev.audience_mode === 'priority' && ev.audience_open_at
    ? `Sign-ups are reserved to ${groups} until ${openDate(ev.audience_open_at)}. Log in with your member account, or come back after that.`
    : `This event is reserved to ${groups}. Log in with your member account.`
}

export const AUDIENCE_SELF_ERROR = 'This event is reserved: you can only sign up yourself, with the email of your account.'

/**
 * Why this person cannot sign these people up, or null. While the event is
 * restricted, the only sign-up accepted is the person's own.
 */
export function audienceProblem(
  ev: AudienceFields,
  viewer: AudienceViewer,
  emails: readonly (string | null | undefined)[],
  seats = 1,
  now: Date = new Date(),
): { error: string; code: 'audience' | 'audience_self' } | null {
  if (!isAudienceRestricted(ev, now)) return null
  if (!audienceAllows(ev, viewer, now)) return { error: audienceError(ev), code: 'audience' }
  const own = viewer.email?.trim().toLowerCase()
  const others = emails.some(e => !own || e?.trim().toLowerCase() !== own)
  return others || emails.length > 1 || seats > 1 ? { error: AUDIENCE_SELF_ERROR, code: 'audience_self' } : null
}
