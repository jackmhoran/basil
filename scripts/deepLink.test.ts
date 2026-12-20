// Run with: node --test scripts/deepLink.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deepLinkPath, isAuthCallback } from '../src/lib/deepLink.ts'

const site = 'https://basil.basil-create.workers.dev'
const cases: [string, string | null][] = [
  [`${site}/a/123#comments`, '/a/123#comments'],
  [`${site}/u/test_sam?view=projects`, '/u/test_sam?view=projects'],
  [`${site}/`, '/'],
  ['basil://a/123', '/a/123'],
  ['basil://u/test_sam', '/u/test_sam'],
  ['basil://notifications', '/notifications'],
  ['basil:///p/9', '/p/9'],
  [`${site}/nope/1`, null],
  ['https://evil.example/a/123', null],
  ['https://basil.basil-create.workers.dev.evil.example/a/1', null],
  ['http://basil.basil-create.workers.dev/a/1', null],
  ['basil://evil.example/a/1', null],
  ['javascript:alert(1)', null],
  ['not a url', null],
]
for (const [url, want] of cases) test(`${url} → ${want}`, () => assert.equal(deepLinkPath(url), want))

test('auth callback', () => {
  assert.equal(isAuthCallback('basil://auth/callback?code=x'), true)
  assert.equal(isAuthCallback(`${site}/a/1`), false)
  assert.equal(deepLinkPath('basil://auth/callback?code=x'), null)
})
