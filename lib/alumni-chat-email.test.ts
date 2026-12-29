import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alumniBookingEmail, cancellationEmail, memberBookingEmail } from './alumni-chat-email.ts'

const base = {
  alumnusName: 'Ada Example',
  member: { name: 'Max <b>Test</b>', role: 'Member', course: 'Finance · Master, year 1', email: 'max@example.test', linkedin: 'javascript:alert(1)' },
  startsAt: '2027-01-06T17:00:00.000Z',
  link: 'https://meet.example.test/room',
  context: 'About M&A <script>',
  documents: [{ name: 'cv.pdf', url: 'https://alatainvestmentclub.com/api/alumni-chat/documents/1' }],
}

test('the alumnus gets who, when (Rome), link, context and documents, escaped', () => {
  const { subject, html } = alumniBookingEmail(base)
  assert.match(subject, /Wed, 6 January 2027 at 18:00/)
  for (const part of ['18:00 (Europe/Rome)', 'max@example.test', 'Finance · Master, year 1', 'https://meet.example.test/room', 'About M&amp;A &lt;script&gt;', 'cv.pdf']) {
    assert.ok(html.includes(part), part)
  }
  assert.ok(!html.includes('<script>') && !html.includes('<b>Test'))
  assert.ok(!html.includes('href="javascript:'))
})

test('empty fields leave no row', () => {
  const { html } = alumniBookingEmail({ ...base, member: { ...base.member, course: null, linkedin: null }, documents: [] })
  assert.ok(!html.includes('LinkedIn') && !html.includes('Documents') && !html.includes('Course'))
})

test('the member gets alumnus, time and link, escaped', () => {
  const { subject, html } = memberBookingEmail({ memberName: 'Max', alumnusName: 'Ada <i>Example</i>', startsAt: base.startsAt, link: base.link, context: 'M&A' })
  assert.match(subject, /Wed, 6 January 2027 at 18:00/)
  for (const part of ['18:00 (Europe/Rome)', base.link, 'M&amp;A', 'cancel from']) assert.ok(html.includes(part), part)
  assert.ok(!html.includes('<i>'))
})

test('a cancellation says which call and who cancelled', () => {
  const { subject, html } = cancellationEmail({ to: 'Max', otherName: 'Ada Example', startsAt: base.startsAt, cancelledBy: 'Ada Example' })
  assert.match(subject, /^Cancelled: .*Ada Example.*18:00/)
  assert.ok(html.includes('Cancelled by') && html.includes('will not take place'))
})
