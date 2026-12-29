import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  computeMembershipExpiry, expiryAfterPayment, isAlreadyPaid, trialEnd, needsTrialStart, trialReminderStage,
  isFeeExempt, isMembershipActive, isOnTrial, membershipGate, membershipValidUntil,
} from './membership.ts'

const NOW = new Date('2027-03-01T12:00:00Z') // past 31/12/2026 and its grace period
const LAST_YEAR = '2026-12-31T22:59:59.000Z'
const fields = (role: string, expires: string | null, removed: string | null = null) =>
  ({ role, membership_expires_at: expires, membership_removed_at: removed })

test('only the BoD is exempt from the fee', () => {
  assert.equal(isFeeExempt({ role: 'bod' }), true)
  for (const role of ['director', 'member', 'lab', 'media', 'career', 'events', 'alumni', null]) {
    assert.equal(isFeeExempt({ role }), false, String(role))
  }
  assert.equal(isFeeExempt(null), false)
})

test('the BoD is always active and never gated, whatever the dates say', () => {
  for (const m of [fields('bod', null), fields('bod', LAST_YEAR), fields('bod', null, '2026-11-01T00:00:00Z')]) {
    assert.equal(isMembershipActive(m, NOW), true)
    assert.equal(membershipGate(m, NOW), 'open')
  }
})

test('Management pays like everybody else', () => {
  assert.equal(isMembershipActive(fields('director', LAST_YEAR), NOW), false)
  assert.equal(membershipGate(fields('director', LAST_YEAR), NOW), 'expired')
  assert.equal(membershipGate(fields('director', null), NOW), 'never_paid')
})

test('whoever leaves the BoD is back to the normal rules on the stored date', () => {
  const before = fields('bod', LAST_YEAR)
  const after = { ...before, role: 'member' }
  assert.equal(isMembershipActive(before, NOW), true)
  assert.equal(isMembershipActive(after, NOW), false)
  assert.equal(membershipGate(after, NOW), 'expired')
})

test('normal members: active until the expiry, then grace, removal cuts at once', () => {
  const inGrace = new Date('2027-01-10T12:00:00Z')
  assert.equal(isMembershipActive(fields('member', LAST_YEAR), new Date('2026-12-30T12:00:00Z')), true)
  assert.equal(isMembershipActive(fields('member', LAST_YEAR), inGrace), false)
  assert.equal(membershipGate(fields('member', LAST_YEAR), inGrace), 'open')
  assert.equal(membershipGate(fields('member', null, '2026-11-01T00:00:00Z'), inGrace), 'removed')
  assert.equal(isMembershipActive(null, NOW), false)
})

const iso = (s: string) => computeMembershipExpiry(new Date(s)).toISOString()

// 31/12 23:59:59 in Europe/Rome (CET, UTC+1 in winter) is 22:59:59Z.
test('every fee expires on 31/12 of the year it is paid, whatever the month', () => {
  assert.equal(iso('2027-01-02T10:00:00Z'), '2027-12-31T22:59:59.000Z')
  assert.equal(iso('2027-10-05T10:00:00Z'), '2027-12-31T22:59:59.000Z')
  assert.equal(iso('2027-12-31T12:00:00Z'), '2027-12-31T22:59:59.000Z')
  assert.equal(iso('2026-12-31T23:30:00Z'), '2027-12-31T22:59:59.000Z') // already 2027 in Rome
})

test('a payment never shortens a later date; a paid year cannot be paid again', () => {
  const now = new Date('2026-12-29T12:00:00Z')
  assert.equal(expiryAfterPayment('2027-12-31T22:59:59.000Z', now).toISOString(), '2027-12-31T22:59:59.000Z')
  assert.equal(expiryAfterPayment(null, now).toISOString(), '2026-12-31T22:59:59.000Z')
  assert.equal(isAlreadyPaid('2026-12-31T23:59:59.000Z', now), true)
  assert.equal(isAlreadyPaid('2026-12-31T22:59:59.000Z', new Date('2027-01-02T12:00:00Z')), false)
  assert.equal(isAlreadyPaid(null, now), false)
})

const trial = (ends: string | null, extra = {}) => ({ ...fields('member', null), trial_eligible: true, trial_ends_at: ends, ...extra })
const end = (s: string) => trialEnd(new Date(s)).toISOString()

test('the free month is one calendar month and never goes past 31/12', () => {
  assert.equal(end('2027-03-10T09:00:00Z'), '2027-04-10T08:00:00.000Z') // same Rome time across DST
  assert.equal(end('2027-01-31T09:00:00Z'), '2027-02-28T09:00:00.000Z')
  assert.equal(end('2027-11-20T09:00:00Z'), '2027-12-20T09:00:00.000Z')
  assert.equal(end('2027-12-10T09:00:00Z'), '2027-12-31T22:59:59.000Z')
})

test('the free month starts once, only for new members', () => {
  assert.equal(needsTrialStart(trial(null), NOW), true)
  assert.equal(needsTrialStart(trial('2027-01-01T00:00:00Z'), NOW), false) // already used
  assert.equal(needsTrialStart(fields('member', null), NOW), false) // existing member
  assert.equal(needsTrialStart(trial(null, { role: 'bod' }), NOW), false)
  assert.equal(needsTrialStart(trial(null, { membership_expires_at: LAST_YEAR }), new Date('2026-12-01T00:00:00Z')), false)
})

test('during the free month the member is active; after it the normal block, with no grace', () => {
  const m = trial('2027-03-05T12:00:00Z')
  assert.equal(isMembershipActive(m, NOW), true)
  assert.equal(isOnTrial(m, NOW), true)
  assert.equal(membershipGate(m, NOW), 'open')
  const over = new Date('2027-03-05T12:00:01Z')
  assert.equal(isMembershipActive(m, over), false)
  assert.equal(membershipGate(m, over), 'never_paid')
  assert.equal(isMembershipActive({ ...m, membership_removed_at: '2027-02-01T00:00:00Z' }, NOW), false)
  const paid = { ...m, membership_expires_at: '2027-12-31T22:59:59.000Z' }
  assert.equal(isOnTrial(paid, NOW), false)
  assert.equal(membershipValidUntil(paid), '2027-12-31T22:59:59.000Z')
})

test('two trial reminders: a week before and the day before, once each', () => {
  const m = trial('2027-03-20T12:00:00Z')
  const at = (d: string, sent: number | null = null) => trialReminderStage({ ...m, trial_reminder_sent: sent }, new Date(d))
  assert.equal(at('2027-03-12T09:00:00Z'), null)
  assert.equal(at('2027-03-13T09:00:00Z'), 7)
  assert.equal(at('2027-03-15T09:00:00Z', 7), null)
  assert.equal(at('2027-03-19T09:00:00Z', 7), 1)
  assert.equal(at('2027-03-19T09:00:00Z', 1), null)
  assert.equal(at('2027-03-20T13:00:00Z'), null)
})
