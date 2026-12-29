import { test } from 'node:test'
import assert from 'node:assert/strict'
import { feeFor, formatEuro, isLinkedInUrl, isOperatingMember, parseRequest, paymentOnDecision } from './mentorship.ts'

test('operating members are free, plain members and alumni pay', () => {
  for (const role of ['lab', 'media', 'events', 'career', 'bod', 'director']) assert.equal(isOperatingMember(role), true, role)
  assert.equal(isOperatingMember('member', ['lab']), true)
  assert.equal(isOperatingMember('member', []), false)
  assert.equal(isOperatingMember('alumni', ['alumni']), false)
  assert.equal(feeFor(true, 80_000), 0)
  assert.equal(feeFor(false, 80_000), 80_000)
})

test('a request needs goal, area and role', () => {
  assert.ok('error' in parseRequest({ goal: 'x', interest_area: ' ', target_role: 'y' }))
  assert.deepEqual(parseRequest({ goal: ' g ', interest_area: 'a', target_role: 'r' }), { goal: 'g', interest_area: 'a', target_role: 'r' })
})

test('nothing is due before an approval', () => {
  assert.equal(paymentOnDecision('approved', 80_000), 'due')
  assert.equal(paymentOnDecision('approved', 0), 'not_required')
  assert.equal(paymentOnDecision('rejected', 80_000), 'not_required')
})

test('price and LinkedIn formats', () => {
  assert.equal(formatEuro(80_000), '€800')
  assert.equal(isLinkedInUrl('https://www.linkedin.com/in/x'), true)
  assert.equal(isLinkedInUrl('javascript:alert(1)'), false)
})
