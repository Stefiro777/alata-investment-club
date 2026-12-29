import { test } from 'node:test'
import assert from 'node:assert/strict'
import { archivePath } from './archive-path.ts'

test('a stored path is used as it is', () => {
  assert.equal(archivePath('17-abc-Statuto.pdf'), '17-abc-Statuto.pdf')
})

test('an old public URL becomes its path', () => {
  assert.equal(
    archivePath('https://x.supabase.co/storage/v1/object/public/admin-archive/17-abc-My%20file.pdf?t=1'),
    '17-abc-My file.pdf',
  )
})

test('another web address is left alone', () => {
  assert.equal(archivePath('https://example.com/file.pdf'), null)
})
