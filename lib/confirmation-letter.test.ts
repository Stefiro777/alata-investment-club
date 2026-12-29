import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { canRequestLetter, letterText, LIMITS, missingData, parseLetterRequest, servingPhrase } from './confirmation-letter.ts'
import { buildConfirmationPdf } from './confirmation-pdf.ts'

const NOW = new Date('2027-03-01T12:00:00Z')
const paid = (role: string) => ({ role, membership_expires_at: '2027-12-31T22:59:59Z' })

test('only active operating members', () => {
  for (const r of ['lab', 'media', 'events', 'career', 'director', 'bod']) assert.equal(canRequestLetter(paid(r), NOW), true, r)
  for (const r of ['member', 'engineering', 'legal', 'alumni']) assert.equal(canRequestLetter(paid(r), NOW), false, r)
  assert.equal(canRequestLetter({ role: 'lab', membership_expires_at: null }, NOW), false)
  assert.equal(canRequestLetter({ role: 'lab', membership_expires_at: null, trial_ends_at: '2027-03-20T00:00:00Z' }, NOW), false)
  assert.equal(canRequestLetter({ ...paid('media'), membership_removed_at: '2027-01-01T00:00:00Z' }, NOW), false)
  assert.equal(canRequestLetter(null, NOW), false)
})

test('the typed fields are cleaned and limited', () => {
  const ok = parseLetterRequest({ kind: 'study', programme: '  MSc   Finance\n', institution: 'Università Bocconi', city: ' ', joined: '2024-09' }, NOW)
  assert.deepEqual(ok, { kind: 'study', programme: 'MSc Finance', institution: 'Università Bocconi', city: null, joined: '2024-09' })
  for (const bad of [
    { kind: 'other', programme: 'a', institution: 'b' },
    { kind: 'work', programme: '', institution: 'b' },
    { kind: 'work', programme: 'x'.repeat(LIMITS.programme + 1), institution: 'b' },
    { kind: 'work', programme: 'Analyst <b>', institution: 'b' },
  ]) assert.ok('error' in parseLetterRequest({ joined: '2024-09', ...bad }, NOW), JSON.stringify(bad))
})

test('the joining month is required, from 2023, never in the future', () => {
  const ask = (joined: unknown, now = NOW) => parseLetterRequest({ kind: 'work', programme: 'a', institution: 'b', joined }, now)
  for (const bad of [undefined, '', '2024', '2024-13', '2022-12', '2027-04', 202401]) assert.ok('error' in ask(bad), String(bad))
  for (const good of ['2023-01', '2027-03']) assert.ok(!('error' in ask(good)), good)
  // 31 March 23:30 UTC is already April in Rome.
  assert.ok(!('error' in ask('2027-04', new Date('2027-03-31T23:30:00Z'))))
})

const member = { full_name: 'Jane Doe', role: 'lab', teams: ['lab'], lab_subdivision: 'ma' }

test('missing account data blocks the letter', () => {
  assert.deepEqual(missingData(member), [])
  assert.equal(missingData({ ...member, full_name: ' ', lab_subdivision: null }).length, 2)
  assert.deepEqual(missingData({ ...member, role: 'bod', lab_subdivision: null }), [])
})

test('how the role is described', () => {
  assert.equal(servingPhrase(member), 'in the Lab (M&A division)')
  assert.equal(servingPhrase({ role: 'events', teams: ['career', 'events'] }), 'in the Events team and the Career team')
  assert.equal(servingPhrase({ role: 'media', teams: null }), 'in the Media team')
  assert.equal(servingPhrase({ role: 'bod', teams: ['lab'] }), 'on the Board of Directors')
  assert.equal(servingPhrase({ role: 'director' }), 'in Management')
})

test('the words change with study and work', () => {
  const study = letterText(member, { kind: 'study', programme: 'MSc Finance', institution: 'LSE', city: 'London', joined: '2024-09' }, NOW)
  assert.equal(study.date, 'Brescia, 1 March 2027')
  assert.equal(study.addressee[1], 'MSc Finance, LSE, London')
  assert.match(study.paragraphs[0], /since September 2024\.$/)
  assert.equal(study.salutation, 'Dear Members of the Admissions Committee,')
  const work = letterText(member, { kind: 'work', programme: 'Analyst', institution: 'ACME', city: null, joined: '2024-09' }, NOW)
  assert.equal(work.salutation, 'Dear Hiring Team,')
})

test('one page, even with the longest values', async () => {
  const long = (n: number) => 'Wwwwwwwww '.repeat(12).slice(0, n)
  const text = letterText(
    { ...member, full_name: 'Maria Vittoria Alessandra Dell’Acqua Castelbarco Visconti', role: 'events', teams: ['lab', 'media', 'events', 'career'], lab_subdivision: 'equity_valuation' },
    { kind: 'study', programme: long(LIMITS.programme), institution: long(LIMITS.institution), city: long(LIMITS.city), joined: '2024-09' },
    NOW,
  )
  const pdf = await PDFDocument.load(await buildConfirmationPdf(text))
  assert.equal(pdf.getPageCount(), 1)
})
