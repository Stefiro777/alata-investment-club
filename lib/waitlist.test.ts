import { test } from 'node:test'
import assert from 'node:assert/strict'
import { batchFailure, dailyCap, openingEmail, parseSignup, reusesOpening } from './waitlist.ts'

test('signup: the questions of the application, normalised, consent required', () => {
  const ok = { nome: ' Ada ', cognome: 'Test', email: ' Ada@Example.INVALID ', telephone_number: '+39 333 123 4567', degree_programme: 'Economics', motivazione: 'I like markets.', consent: true }
  assert.deepEqual(parseSignup(ok), { name: 'Ada Test', email: 'ada@example.invalid', first_name: 'Ada', last_name: 'Test', phone: '+393331234567', degree_programme: 'Economics', motivation: 'I like markets.' })
  for (const bad of [{ consent: false }, { nome: '' }, { email: 'no' }, { telephone_number: '12' }, { degree_programme: '' }, { motivazione: 'word '.repeat(201) }]) {
    assert.ok('error' in parseSignup({ ...ok, ...bad }))
  }
})

test('reopening within a week resumes the same opening', () => {
  const now = Date.parse('2027-03-10T12:00:00Z')
  assert.equal(reusesOpening('2027-03-05T12:00:00Z', now), true)
  assert.equal(reusesOpening('2027-03-01T12:00:00Z', now), false)
  assert.equal(reusesOpening(null, now), false)
})

test('batch errors never cause a blind resend', () => {
  assert.equal(batchFailure('daily_quota_exceeded'), 'requeue')
  assert.equal(batchFailure('application_error'), 'retry')
  assert.equal(batchFailure('invalid_idempotent_request'), 'unknown')
  assert.equal(batchFailure('validation_error'), 'failed')
})

test('daily cap falls back to the default', () => {
  assert.equal(dailyCap(undefined), 60)
  assert.equal(dailyCap('abc'), 60)
  assert.equal(dailyCap('500'), 500)
})

test('email: apply and unsubscribe links, escaped name', () => {
  const m = openingEmail({ name: '<b>Ada</b> Test', token: 't-1', siteUrl: 'https://site.test' })
  assert.match(m.html, /https:\/\/site\.test\/join-us#apply-member/)
  assert.match(m.html, /waitlist\/unsubscribe\?token=t-1/)
  assert.match(m.headers['List-Unsubscribe'], /api\/waitlist\/unsubscribe\?token=t-1/)
  assert.doesNotMatch(m.html, /<b>/)
})
