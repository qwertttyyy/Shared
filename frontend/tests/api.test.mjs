import assert from 'node:assert/strict'
import { test } from 'node:test'
import { api, retryRead } from '../src/api.ts'

function waitForAbort(signal) {
  return new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
}

test('a session request times out without an automatic retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(globalThis, 'fetch', (_url, { signal }) => waitForAbort(signal))
  const pending = api.session()
  t.mock.timers.tick(12_000)
  await assert.rejects(pending, error => {
    assert.match(error.message, /не ответил вовремя/)
    assert.equal(retryRead(0, error), false)
    return true
  })
})

test('an unfinished response body also times out', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => ({
    ok: true,
    json: () => waitForAbort(signal),
  }))
  const pending = api.items(1, new AbortController().signal)
  await Promise.resolve()
  t.mock.timers.tick(12_000)
  await assert.rejects(pending, /не ответил вовремя/)
})

test('closing a preview cancels its request without reporting a timeout', async t => {
  t.mock.method(globalThis, 'fetch', (_url, { signal }) => waitForAbort(signal))
  const controller = new AbortController()
  const pending = api.textPreview('file', controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
})
