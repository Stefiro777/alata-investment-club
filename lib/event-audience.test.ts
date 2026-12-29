import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  audienceAllows, audienceBadge, audienceGroupOf, audienceProblem, cleanAudience, isAudienceRestricted,
} from './event-audience.ts'

const NOW = new Date('2027-02-10T12:00:00Z')
const who = (role: string, active = true) => ({ role, active, email: 'a@x.it' })
const nobody = { active: false, role: null, email: null }

test('roles map to their group', () => {
  assert.equal(audienceGroupOf('member'), 'member')
  assert.equal(audienceGroupOf('engineering'), 'engineering')
  assert.equal(audienceGroupOf('legal'), 'legal')
  assert.equal(audienceGroupOf('alumni'), 'alumni')
  for (const r of ['lab', 'media', 'events', 'career', 'director', 'bod']) assert.equal(audienceGroupOf(r), 'operative', r)
  assert.equal(audienceGroupOf(null), null)
})

test('no audience: open to everyone, logged in or not', () => {
  for (const ev of [{}, { audience: null }, { audience: [] }]) {
    assert.equal(isAudienceRestricted(ev, NOW), false)
    assert.equal(audienceAllows(ev, nobody, NOW), true)
  }
  assert.equal(cleanAudience(['nope']), null)
  assert.deepEqual(cleanAudience(['legal', 'member', 'x']), ['member', 'legal'])
})

test('exclusive: only active members of the chosen groups', () => {
  const ev = { audience: ['member', 'operative'], audience_mode: 'exclusive' }
  assert.equal(audienceAllows(ev, who('member'), NOW), true)
  assert.equal(audienceAllows(ev, who('bod'), NOW), true)
  assert.equal(audienceAllows(ev, who('legal'), NOW), false)
  assert.equal(audienceAllows(ev, who('alumni'), NOW), false)
  assert.equal(audienceAllows(ev, who('member', false), NOW), false)
  assert.equal(audienceAllows(ev, nobody, NOW), false)
})

test('priority: the chosen groups first, everyone from the date', () => {
  const ev = { audience: ['legal'], audience_mode: 'priority', audience_open_at: '2027-02-11T12:00:00Z' }
  assert.equal(audienceAllows(ev, who('legal'), NOW), true)
  assert.equal(audienceAllows(ev, who('member'), NOW), false)
  assert.equal(audienceAllows(ev, nobody, NOW), false)
  const later = new Date('2027-02-11T12:00:00Z')
  assert.equal(audienceAllows(ev, nobody, later), true)
  assert.equal(audienceBadge(ev, later), null)
  assert.match(audienceBadge(ev, NOW)!, /^Priority: Legal until 11 February/)
  assert.equal(isAudienceRestricted({ ...ev, audience_open_at: null }, later), true)
})

test('a restricted event only takes your own sign-up', () => {
  const ev = { audience: ['member'], audience_mode: 'exclusive' }
  assert.equal(audienceProblem(ev, who('member'), ['A@x.it '], 1, NOW), null)
  assert.equal(audienceProblem(ev, who('member'), [], 1, NOW), null)
  assert.equal(audienceProblem(ev, who('member'), ['b@x.it'], 1, NOW)!.code, 'audience_self')
  assert.equal(audienceProblem(ev, who('member'), ['a@x.it', 'a@x.it'], 1, NOW)!.code, 'audience_self')
  assert.equal(audienceProblem(ev, who('member'), [], 2, NOW)!.code, 'audience_self')
  assert.equal(audienceProblem(ev, who('legal'), ['a@x.it'], 1, NOW)!.code, 'audience')
  assert.equal(audienceProblem({}, nobody, ['b@x.it', 'c@x.it'], 5, NOW), null)
})
