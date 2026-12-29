import { test } from 'node:test'
import assert from 'node:assert/strict'
import { partnerDocumentPath } from './partner-document-path.ts'

test('a stored path is used as it is', () => {
  assert.equal(partnerDocumentPath('abc/17-My file.pdf'), 'abc/17-My file.pdf')
})

test('an old public URL becomes its path', () => {
  assert.equal(
    partnerDocumentPath('https://x.supabase.co/storage/v1/object/public/partner-documents/abc/17-My%20file.pdf?t=1'),
    'abc/17-My file.pdf',
  )
})

test('any other address is refused', () => {
  assert.equal(partnerDocumentPath('https://example.com/file.pdf'), null)
  assert.equal(partnerDocumentPath(''), null)
})
