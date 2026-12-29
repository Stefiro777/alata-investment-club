import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  fileError, formatCall, isBookable, isOwnDocumentPath, openSlots, parseAvailability, parseMeetingLink, safeFileName,
  type AvailabilityRow,
} from './alumni-chat.ts'
import { membershipGate, isMembershipActive } from './membership.ts'

const NOW = new Date('2027-01-04T09:00:00Z') // Monday, 10:00 in Rome

const weekly: AvailabilityRow = { type: 'weekly', day_of_week: 3, date: null, start_time: '18:00', end_time: '19:00' }

test('weekly windows become half-hour slots in Rome time', () => {
  const slots = openSlots([weekly], [], NOW)
  assert.deepEqual(slots.slice(0, 2).map(s => [s.date, s.time, s.startsAt]), [
    ['2027-01-06', '18:00', '2027-01-06T17:00:00.000Z'],
    ['2027-01-06', '18:30', '2027-01-06T17:30:00.000Z'],
  ])
  assert.equal(formatCall(slots[0].startsAt), 'Wed, 6 January 2027 at 18:00')
})

test('summer time shifts the instant, not the wall clock', () => {
  const [slot] = openSlots([weekly], [], new Date('2027-07-01T09:00:00Z'))
  assert.equal(slot.time, '18:00')
  assert.equal(slot.startsAt, '2027-07-07T16:00:00.000Z')
})

test('48 hours of notice, and taken slots are gone', () => {
  const once: AvailabilityRow = { type: 'once', day_of_week: null, date: '2027-01-06', start_time: '09:30', end_time: '11:00' }
  // 48 hours from NOW is Wednesday 10:00 in Rome.
  assert.deepEqual(openSlots([once], [], NOW).map(s => s.time), ['10:00', '10:30'])
  assert.deepEqual(openSlots([once], ['2027-01-06T09:00:00+00:00'], NOW).map(s => s.time), ['10:30'])
})

test('availability input', () => {
  assert.deepEqual(parseAvailability({ type: 'weekly', day_of_week: '2', start_time: '09:00', end_time: '10:30' }, NOW),
    { type: 'weekly', day_of_week: 2, date: null, start_time: '09:00', end_time: '10:30' })
  for (const bad of [
    { type: 'weekly', day_of_week: 2, start_time: '09:15', end_time: '10:00' },
    { type: 'weekly', day_of_week: 2, start_time: '10:00', end_time: '10:00' },
    { type: 'weekly', day_of_week: 9, start_time: '09:00', end_time: '10:00' },
    { type: 'once', date: '2026-12-01', start_time: '09:00', end_time: '10:00' },
    null,
  ]) assert.ok('error' in parseAvailability(bad, NOW))
})

test('no call link, not visible or not alumni: not bookable', () => {
  const alumnus = { role: 'alumni' }
  const profile = { visible: true, meeting_link: 'https://meet.example.com/a' }
  assert.equal(isBookable(alumnus, profile), true)
  assert.equal(isBookable(alumnus, { ...profile, meeting_link: null }), false)
  assert.equal(isBookable(alumnus, { ...profile, visible: false }), false)
  assert.equal(isBookable({ role: 'member' }, profile), false)
  assert.equal(isBookable(alumnus, null), false)
})

test('call links must be https', () => {
  assert.deepEqual(parseMeetingLink(''), { link: null })
  assert.ok('link' in parseMeetingLink('https://meet.google.com/abc-defg'))
  assert.ok('error' in parseMeetingLink('javascript:alert(1)'))
  assert.ok('error' in parseMeetingLink('meet.google.com/abc'))
})

test('documents: type, size and own folder only', () => {
  assert.equal(fileError({ name: 'CV.PDF', size: 1000 }), null)
  assert.match(fileError({ name: 'run.exe', size: 10 })!, /Allowed/)
  assert.match(fileError({ name: 'a.pdf', size: 11 * 1024 * 1024 })!, /10 MB/)
  assert.equal(safeFileName('Il mio CV (finale)..pdf'), 'Il_mio_CV_finale_.pdf')
  const own = 'me/123e4567-e89b-12d3-a456-426614174000-cv.pdf'
  assert.equal(isOwnDocumentPath(own, 'me'), true)
  assert.equal(isOwnDocumentPath(own, 'someone-else'), false)
  assert.equal(isOwnDocumentPath('me/../x.pdf', 'me'), false)
})

test('alumni are never locked out by the fee, but removal still applies', () => {
  const expired = { role: 'alumni', membership_expires_at: '2025-12-31T22:59:59Z' }
  assert.equal(membershipGate(expired, NOW), 'open')
  assert.equal(membershipGate({ ...expired, membership_expires_at: null }, NOW), 'open')
  assert.equal(membershipGate({ ...expired, membership_removed_at: '2026-01-01T00:00:00Z' }, NOW), 'removed')
  // Booking a call still needs an active membership.
  assert.equal(isMembershipActive(expired, NOW), false)
})
