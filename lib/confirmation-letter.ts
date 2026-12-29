/**
 * "Confirmation of Membership": who may download it, what the member types, what
 * the account must hold, and the words of the letter. No I/O.
 */
import { isMembershipActive, isOnTrial, type MembershipFields } from './membership.ts'

export const SIGNER = {
  name: 'Filippo Lombardi',
  role: 'President and Legal Representative',
  email: 'f.lombardi@alatainvestmentclub.com',
} as const

const LETTER_ROLES: readonly string[] = ['lab', 'media', 'events', 'career', 'director', 'bod']

/** Operating members with an active membership; not during the free month. */
export function canRequestLetter(member: MembershipFields | null | undefined, now: Date = new Date()): boolean {
  return !!member && LETTER_ROLES.includes(member.role ?? '') && !member.membership_removed_at
    && isMembershipActive(member, now) && !isOnTrial(member, now)
}

// ── What the member types ────────────────────────────────────────────────────

export const LIMITS = { programme: 90, institution: 90, city: 60 } as const

/** The first year a member can have joined: the Association was founded then. */
export const FIRST_JOIN_YEAR = 2023

/** `joined` is the month the member says they joined, "YYYY-MM". */
export type LetterRequest = { kind: 'study' | 'work'; programme: string; institution: string; city: string | null; joined: string }

// Latin letters, digits and the punctuation of programme and company names.
const ALLOWED = /^[\p{Script=Latin}\p{M}0-9 .,'’&()/+:;°–—-]*$/u

const FIELD_LABEL = { programme: 'The programme or position', institution: 'The university or company', city: 'The city' } as const

export function parseLetterRequest(body: unknown, now: Date = new Date()): LetterRequest | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>
  if (b.kind !== 'study' && b.kind !== 'work') return { error: 'Choose study or work.' }
  const out = { programme: '', institution: '', city: '' }
  for (const key of ['programme', 'institution', 'city'] as const) {
    const value = typeof b[key] === 'string' ? (b[key] as string).normalize('NFC').replace(/\s+/g, ' ').trim() : ''
    if (!value && key !== 'city') return { error: `${FIELD_LABEL[key]} is required.` }
    if (value.length > LIMITS[key]) return { error: `${FIELD_LABEL[key]} can be at most ${LIMITS[key]} characters.` }
    if (!ALLOWED.test(value)) return { error: `${FIELD_LABEL[key]} contains characters that cannot be used in the letter.` }
    out[key] = value
  }
  const joined = typeof b.joined === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(b.joined) ? b.joined : null
  if (!joined) return { error: 'Choose the month and year you joined the Association.' }
  // "YYYY-MM" strings compare in date order; this month is not the future.
  const month = date(now, { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit' }).split('/').reverse().join('-')
  if (joined < `${FIRST_JOIN_YEAR}-01` || joined > month) return { error: `The date you joined must be between ${FIRST_JOIN_YEAR} and this month.` }
  return { kind: b.kind, programme: out.programme, institution: out.institution, city: out.city || null, joined }
}

// ── What comes from the account ──────────────────────────────────────────────

export type LetterMember = {
  full_name?: string | null
  role: string | null
  teams?: string[] | null
  lab_subdivision?: string | null
}

const SUBDIVISION: Record<string, string> = { macro_markets: 'Macro & Markets', equity_valuation: 'Equity Valuation', ma: 'M&A' }
const TEAMS = ['lab', 'media', 'events', 'career'] as const

/** What is missing from the account, in words for the member; empty when the letter can be issued. */
export function missingData(member: LetterMember): string[] {
  const missing: string[] = []
  if (!member.full_name?.trim()) missing.push('your full name')
  if (member.role === 'lab' && !SUBDIVISION[member.lab_subdivision ?? '']) missing.push('your Lab subdivision')
  return missing
}

/** "serves …": the Board, Management, or the teams of the member. */
export function servingPhrase(member: LetterMember): string {
  if (member.role === 'bod') return 'on the Board of Directors'
  if (member.role === 'director') return 'in Management'
  const sub = SUBDIVISION[member.lab_subdivision ?? '']
  const names = TEAMS.filter(t => t === member.role || member.teams?.includes(t)).map(t => {
    if (t === 'lab') return sub ? `the Lab (${sub} division)` : 'the Lab'
    return `the ${t[0].toUpperCase()}${t.slice(1)} team`
  })
  const last = names.pop()
  return `in ${names.length ? `${names.join(', ')} and ${last}` : last}`
}

// ── The letter ───────────────────────────────────────────────────────────────

const date = (d: Date, options: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', options)

export function letterText(member: LetterMember, req: LetterRequest, issuedAt: Date = new Date()) {
  const name = member.full_name!.trim()
  const since = date(new Date(`${req.joined}-15T12:00:00Z`), { timeZone: 'UTC', month: 'long', year: 'numeric' })
  const study = req.kind === 'study'
  return {
    date: `Brescia, ${date(issuedAt, { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' })}`,
    addressee: [study ? 'To the Admissions Committee' : 'To the Hiring Team', `${req.programme}, ${req.institution}${req.city ? `, ${req.city}` : ''}`],
    subject: `Subject: Confirmation of Membership – ${name}`,
    salutation: study ? 'Dear Members of the Admissions Committee,' : 'Dear Hiring Team,',
    paragraphs: [
      `I, the undersigned ${SIGNER.name}, ${SIGNER.role} of Alata Investment Club APS, hereby confirm that ${name} has been an active member of the Association since ${since}.`,
      'Alata is an investment club based in Brescia, founded in 2023 and registered as an Associazione di Promozione Sociale in the Italian National Register of the Third Sector (RUNTS). It brings together more than 100 university students and young professionals and prepares them for careers in finance and economics through research, career talks, company visits and mentorship from alumni.',
      `${name} currently serves ${servingPhrase(member)}, where they take an active part in the Association's work.`,
      `This letter is issued at the member's request in support of their application to ${req.programme} at ${req.institution}. I remain available for any further information.`,
    ],
    closing: 'Yours faithfully,',
    signature: [SIGNER.name, SIGNER.role, SIGNER.email],
  }
}
