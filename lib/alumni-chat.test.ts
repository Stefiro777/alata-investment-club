import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bookingWindow, fileError, formatCall, isBookable, isOwnDocumentPath, openSlots, parseAvailability, parseMeetingLink, safeFileName,
  type AvailabilityRow,
} from './alumni-chat.ts'
import { membershipGate, isMembershipActive } from './membership.ts'

const NOW = new Date('2027-01-04T09:00:00Z') // Monday, 10:00 in Rome

const weekly: AvailabilityRow = { type: 'weekly', day_of_week: 3, date: null, start_time: '18:00', end_time: '20:00' }

test('bookings open on the 1st at 00:00 Rome and close 48 hours later', () => {
  const at = (iso: string) => bookingWindow(new Date(iso))
  assert.equal(at('2027-01-31T22:59:59Z').open, false) // 31/01 23:59 in Rome
  assert.deepEqual(at('2027-01-31T23:00:00Z'), { open: true, closesAt: '2027-02-02T23:00:00.000Z', opensAt: '2027-02-28T23:00:00.000Z' })
  assert.equal(at('2027-02-02T22:59:59Z').open, true)
  assert.equal(at('2027-02-02T23:00:00Z').open, false) // 3/02 00:00 in Rome
  // Year change.
  assert.equal(at('2026-12-31T23:00:00Z').open, true)
  assert.equal(at('2026-12-29T12:00:00Z').opensAt, '2026-12-31T23:00:00.000Z')
})

test('the window follows summer time', () => {
  // April opens at 22:00 UTC (CEST), November at 23:00 UTC (CET).
  assert.equal(bookingWindow(new Date('2027-03-31T22:00:00Z')).open, true)
  assert.equal(bookingWindow(new Date('2027-03-31T21:59:59Z')).open, false)
  assert.equal(bookingWindow(new Date('2027-10-31T23:00:00Z')).open, true)
  assert.equal(bookingWindow(new Date('2027-10-31T22:59:59Z')).open, false)
})

test('one-hour slots, in Rome time, of the current month only', () => {
  const slots = openSlots([weekly], [], NOW)
  assert.deepEqual(slots.slice(0, 2).map(s => [s.date, s.time, s.startsAt]), [
    ['2027-01-06', '18:00', '2027-01-06T17:00:00.000Z'],
    ['2027-01-06', '19:00', '2027-01-06T18:00:00.000Z'],
  ])
  assert.ok(slots.every(s => s.date.startsWith('2027-01')))
  assert.equal(slots.at(-1)!.date, '2027-01-27')
  assert.equal(formatCall(slots[0].startsAt), 'Wed, 6 January 2027 at 18:00')
})

test('summer time shifts the instant, not the wall clock', () => {
  const march = openSlots([weekly], [], new Date('2027-03-01T09:00:00Z'))
  assert.equal(march.find(s => s.date === '2027-03-24' && s.time === '18:00')!.startsAt, '2027-03-24T17:00:00.000Z')
  assert.equal(march.find(s => s.date === '2027-03-31' && s.time === '18:00')!.startsAt, '2027-03-31T16:00:00.000Z')
  // 28 March 2027 jumps from 02:00 to 03:00.
  const night: AvailabilityRow = { type: 'once', day_of_week: null, date: '2027-03-28', start_time: '01:00', end_time: '04:00' }
  assert.deepEqual(openSlots([night], [], new Date('2027-03-01T09:00:00Z')).map(s => s.time), ['01:00', '03:00'])
})

test('48 hours of notice, and taken slots are gone', () => {
  const once: AvailabilityRow = { type: 'once', day_of_week: null, date: '2027-01-06', start_time: '09:00', end_time: '12:00' }
  // 48 hours from NOW is Wednesday 10:00 in Rome.
  assert.deepEqual(openSlots([once], [], NOW).map(s => s.time), ['10:00', '11:00'])
  assert.deepEqual(openSlots([once], ['2027-01-06T09:00:00+00:00'], NOW).map(s => s.time), ['11:00'])
})

test('availability input', () => {
  assert.deepEqual(parseAvailability({ type: 'weekly', day_of_week: '2', start_time: '09:00', end_time: '11:00' }, NOW),
    { type: 'weekly', day_of_week: 2, date: null, start_time: '09:00', end_time: '11:00' })
  for (const bad of [
    { type: 'weekly', day_of_week: 2, start_time: '09:30', end_time: '11:00' },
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
