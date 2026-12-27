import assert from 'node:assert/strict'
import { subscribe, unsubscribe } from 'node:diagnostics_channel'
import { once } from 'node:events'
import { createServer, type ServerResponse } from 'node:http'
import { test, type TestContext } from 'node:test'
import { fetchInTime } from './fetchInTime.ts'

async function serve(t: TestContext, respond: (response: ServerResponse) => void) {
  const server = createServer((_, response) => respond(response)).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  return `http://127.0.0.1:${typeof address === 'object' ? address?.port : ''}/`
}

test('an answer in time leaves no timer and no listener behind', async (t) => {
  const { signal } = new AbortController()
  const removed = t.mock.method(AbortSignal.prototype, 'removeEventListener')
  const [started, cleared] = [t.mock.method(globalThis, 'setTimeout'), t.mock.method(globalThis, 'clearTimeout')]
  const request = new Request(await serve(t, (response) => response.end('{"a":1}')), { signal })
  const response = await fetchInTime(request)
  assert.deepEqual(await response.json(), { a: 1 })
  assert.ok(removed.mock.calls.some((call) => call.this === request.signal && call.arguments[0] === 'abort'))
  const limit = started.mock.calls.find((call) => call.arguments[1] === 15_000)?.result
  assert.ok(limit && cleared.mock.calls.some((call) => call.arguments[0] === limit))
})

test('an answer that stops half way is given up after 15 seconds', { timeout: 5_000 }, async (t) => {
  const url = await serve(t, (response) => response.write('{"a":'))
  const begun = new Promise<void>((resolve) => {
    const report = () => setImmediate(resolve)
    subscribe('undici:request:headers', report)
    t.after(() => unsubscribe('undici:request:headers', report))
  })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const outcome = assert.rejects(fetchInTime(new Request(url)), { name: 'AbortError' })
  await begun
  t.mock.timers.tick(15_000)
  await outcome
})

test('a request dropped before it starts is never sent', async (t) => {
  const sent = t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response('{}')))
  await assert.rejects(fetchInTime(new Request('http://mock/', { signal: AbortSignal.abort() })), { name: 'AbortError' })
  assert.equal(sent.mock.callCount(), 0)
})

test('a request nobody waits for any more is dropped', { timeout: 5_000 }, async (t) => {
  const reader = new AbortController()
  let isDropped = () => {}
  const dropped = new Promise<void>((resolve) => {
    isDropped = resolve
  })
  const url = await serve(t, (response) => {
    response.on('close', isDropped)
    reader.abort()
  })
  await assert.rejects(fetchInTime(new Request(url, { signal: reader.signal })), { name: 'AbortError' })
  await dropped
})
