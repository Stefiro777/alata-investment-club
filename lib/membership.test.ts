import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  computeMembershipExpiry, renewalRuleFromSettings, DEFAULT_RENEWAL_RULE,
  isFeeExempt, isMembershipActive, membershipGate,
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
test('paid before the 1 October cutoff: expires 31/12 of the same year', () => {
  assert.equal(iso('2026-03-15T10:00:00Z'), '2026-12-31T22:59:59.000Z')
  assert.equal(iso('2026-09-30T21:59:59Z'), '2026-12-31T22:59:59.000Z') // 30/9 23:59:59 Rome
})

test('paid from the 1 October cutoff: expires 31/12 of the next year', () => {
  assert.equal(iso('2026-09-30T22:00:00Z'), '2027-12-31T22:59:59.000Z') // 1/10 00:00 Rome
  assert.equal(iso('2026-10-05T10:00:00Z'), '2027-12-31T22:59:59.000Z')
  assert.equal(iso('2026-12-31T12:00:00Z'), '2027-12-31T22:59:59.000Z')
})

test('the year is read in Rome, not UTC (New Year boundary)', () => {
  // 31/12/2026 23:30 UTC is already 1/1/2027 00:30 in Rome
  assert.equal(iso('2026-12-31T23:30:00Z'), '2027-12-31T22:59:59.000Z')
})

test('a custom cutoff is honoured', () => {
  const rule = { cutoffMonth: 11, cutoffDay: 15 }
  assert.equal(computeMembershipExpiry(new Date('2026-11-14T12:00:00Z'), rule).toISOString(), '2026-12-31T22:59:59.000Z')
  assert.equal(computeMembershipExpiry(new Date('2026-11-15T12:00:00Z'), rule).toISOString(), '2027-12-31T22:59:59.000Z')
})

test('renewalRuleFromSettings falls back to the default on bad input', () => {
  assert.deepEqual(renewalRuleFromSettings(null), DEFAULT_RENEWAL_RULE)
  assert.deepEqual(renewalRuleFromSettings({ renewal_cutoff_month: 13, renewal_cutoff_day: 1 }), DEFAULT_RENEWAL_RULE)
  assert.deepEqual(renewalRuleFromSettings({ renewal_cutoff_month: 9, renewal_cutoff_day: 15 }), { cutoffMonth: 9, cutoffDay: 15 })
})
