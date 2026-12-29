// Mentorship (private area only): who pays, and what a request must contain. No I/O.

export const DEFAULT_PRICE_CENTS = 80_000
export const PHOTO_BUCKET = 'mentorship-photos'

const OPERATIVE = ['lab', 'media', 'events', 'career']
const BOARD = ['bod', 'director']

/**
 * Operating members apply for free: BoD, Management, and whoever works in Lab,
 * Media, Events or Career (by role or by team). Everyone else pays, after the
 * Board has approved the request.
 */
export function isOperatingMember(role: string | null | undefined, teams?: readonly string[] | null): boolean {
  if (role && (OPERATIVE.includes(role) || BOARD.includes(role))) return true
  return !!teams?.some(t => OPERATIVE.includes(t))
}

export const feeFor = (operating: boolean, priceCents: number) => (operating ? 0 : priceCents)

export const formatEuro = (cents: number) =>
  `€${(cents / 100).toLocaleString('en-GB', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`

export type MentorshipRequest = { goal: string; interest_area: string; target_role: string }

export function parseRequest(body: Record<string, unknown>): MentorshipRequest | { error: string } {
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const goal = text(body.goal)
  const interest_area = text(body.interest_area)
  const target_role = text(body.target_role)
  if (!goal || !interest_area || !target_role) return { error: 'Please fill in all three fields.' }
  if (goal.length > 2000) return { error: 'Keep your goal under 2000 characters.' }
  if (interest_area.length > 200 || target_role.length > 200) return { error: 'Keep the area and the role under 200 characters.' }
  return { goal, interest_area, target_role }
}

export const isLinkedInUrl = (url: string) => /^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(url)

/** Payment starts to be due only when a paid request is approved. */
export const paymentOnDecision = (status: 'approved' | 'rejected', feeCents: number) =>
  status === 'approved' && feeCents > 0 ? 'due' : 'not_required'
