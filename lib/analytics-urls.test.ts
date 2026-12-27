import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyticsReferrer, analyticsUrl, isExcludedPath } from './analytics-urls.ts'

const SITE = 'https://alatainvestmentclub.com'

test('private areas and token pages are excluded, with their sub-pages', () => {
  for (const p of ['/admin', '/admin/crm', '/dashboard/team', '/login', '/accept-invite', '/reset-password', '/update-password', '/verify/abc']) {
    assert.equal(isExcludedPath(p), true, p)
  }
  for (const p of ['/', '/events', '/administration', '/login-help', '/cookie-policy']) {
    assert.equal(isExcludedPath(p), false, p)
  }
})

test('only campaign parameters survive, never tokens or hashes', () => {
  assert.equal(
    analyticsUrl(`${SITE}/events?token=secret&utm_source=ig&gclid=x&session_id=y#access_token=z`),
    `${SITE}/events?utm_source=ig&gclid=x`,
  )
})

test('a referrer from an invite page does not carry its token', () => {
  assert.equal(analyticsReferrer(`${SITE}/accept-invite?token=secret`, SITE), `${SITE}/`)
  assert.equal(analyticsReferrer(`${SITE}/events?x=1`, SITE), `${SITE}/events`)
  assert.equal(analyticsReferrer('https://www.google.com/', SITE), 'https://www.google.com/')
  assert.equal(analyticsReferrer('', SITE), '')
})
