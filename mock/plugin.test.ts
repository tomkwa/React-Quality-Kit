import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { createApi } from './api.ts'
import { mockApi } from './plugin.ts'

const url = (path: string) => new URL(path, 'http://mock')
const schema = { type: 'object', required: ['total', 'version'], additionalProperties: false, properties: { total: { type: 'integer' }, version: { type: 'string' } } }
const responses = { 200: { content: { 'application/json': { schema } } } }
const box = { paths: { '/boxes/{id}': { get: { responses } }, '/boxes/{id}/more': { post: { responses } } } }

test('a refused write leaves no trace, even when its handler already changed something', () => {
  const api = createApi(box, () => ({ total: 1 }), (route, { state }) => {
    if (route.startsWith('GET')) return state
    state.total += 1
    return 'TOO_MANY'
  })
  assert.deepEqual(api('POST', url('/boxes/7/more'), {}, '', { 'if-match': '"0.0"', 'idempotency-key': 'k' }), [409, { error: 'TOO_MANY' }])
  assert.deepEqual(api('GET', url('/boxes/7'), undefined), [200, { total: 1, version: '0.0' }])
})

test('a save that removes its document, and its repeat, say that it is gone', () => {
  const api = createApi(box, () => ({ total: 1 }), (route, { state }) => {
    if (route.startsWith('GET')) return state.total > 0 ? state : undefined
    state.total -= 1
    return undefined
  })
  const last = () => api('POST', new URL('/boxes/7/more', 'http://mock'), {}, '', { 'if-match': '"0.0"', 'idempotency-key': 'k' })
  assert.deepEqual(last(), [410, { error: 'GONE' }])
  assert.deepEqual(last(), [410, { error: 'GONE' }])
})

test('a list gives each document the version a save of it needs', () => {
  const list = { responses: { 200: { content: { 'application/json': { schema: { type: 'object', required: ['boxes'], properties: { boxes: { type: 'array', items: schema } } } } } } } }
  const api = createApi({ paths: { ...box.paths, '/boxes': { get: list } } }, () => ({ total: 1 }), (route, { state, versionOf }) => {
    if (route === 'GET /boxes') return { boxes: [{ ...state, version: versionOf('/boxes/7') }] }
    if (route.startsWith('GET')) return state
    state.total += 1
    return undefined
  })
  assert.equal(api('POST', url('/boxes/7/more'), {}, '', { 'if-match': '"0.0"', 'idempotency-key': 'k' })[0], 200)
  assert.deepEqual(api('GET', url('/boxes'), undefined), [200, { boxes: [{ total: 2, version: '1.0' }] }])
})

test('a handler that breaks the contract is reported, not shown', () => {
  const api = createApi(box, () => ({}), () => ({ total: 'many' }))
  assert.throws(() => api('GET', new URL('/boxes/7', 'http://mock'), undefined), /breaks the contract/)
})

const counting = (paths: object) =>
  createApi({ paths }, () => ({ total: 1 }), (route, { state }) => {
    if (route.startsWith('GET')) return state
    state.total += 1
    return undefined
  })

test('an address is the same document however it is encoded', () => {
  const api = counting(box.paths)
  assert.equal(api('POST', url('/boxes/a/more'), {}, '', { 'if-match': '"0.0"', 'idempotency-key': '1' })[0], 200)
  assert.deepEqual(api('GET', url('/boxes/%61'), undefined), [200, { total: 2, version: '1.0' }])
  assert.equal(api('POST', url('/boxes/%61/more'), {}, '', { 'if-match': '"0.0"', 'idempotency-key': '2' })[0], 412)
})

test('a broken address is a wrong request', () => {
  assert.deepEqual(counting(box.paths)('GET', url('/boxes/%E0%A4%A'), undefined), [400, { error: 'INVALID_REQUEST' }])
})

test('a read cannot change anything', () => {
  const api = createApi(box, () => ({ total: 1 }), (_, { state }) => {
    state.total += 1
    return state
  })
  api('GET', url('/boxes/a'), undefined)
  assert.deepEqual(api('GET', url('/boxes/a'), undefined), [200, { total: 2, version: '0.0' }])
})

test('a dot in an address is a dot', () => {
  const api = counting({ '/v1.0/boxes/{id}': { get: { responses } } })
  assert.equal(api('GET', url('/v1.0/boxes/a'), undefined)[0], 200)
  assert.equal(api('GET', url('/v1x0/boxes/a'), undefined)[0], 404)
})

test('the same number with another query is another save', () => {
  const api = counting(box.paths)
  const headers = { 'if-match': '"0.0"', 'idempotency-key': '1' }
  assert.equal(api('POST', url('/boxes/a/more?by=1'), {}, '', headers)[0], 200)
  assert.equal(api('POST', url('/boxes/a/more?by=2'), {}, '', headers)[0], 409)
})

test('parameters of the whole address count too', () => {
  const parameters = [{ name: 'X-Shop', in: 'header', required: true, schema: { type: 'string' } }]
  const api = counting({ '/boxes/{id}': { parameters, get: { responses } } })
  assert.equal(api('GET', url('/boxes/a'), undefined)[0], 400)
  assert.equal(api('GET', url('/boxes/a'), undefined, '', { 'x-shop': 'a' })[0], 200)
  const eased = counting({ '/boxes/{id}': { parameters, get: { responses, parameters: [{ ...parameters[0], name: 'x-shop', required: false }] } } })
  assert.equal(eased('GET', url('/boxes/a'), undefined)[0], 200)
})

test('a save under an address that asks for more on every request works like any other', () => {
  const parameters = [
    { name: 'X-Shop', in: 'header', required: true, schema: { type: 'string' } },
    { name: 'year', in: 'query', required: true, schema: { type: 'string' } },
  ]
  const api = counting({ '/boxes/{id}': { parameters, get: { responses }, put: { responses } } })
  const save = (headers: object) => api('PUT', url('/boxes/a?year=2026'), {}, '', { 'if-match': '"0.0"', 'idempotency-key': '1', ...headers })
  assert.equal(save({})[0], 400)
  assert.deepEqual(save({ 'x-shop': 'a' }), [200, { total: 2, version: '1.0' }])
  assert.deepEqual(save({ 'x-shop': 'a' }), [200, { total: 2, version: '1.0' }])
})

test('a small and a capital letter are two parameters, except in headers', () => {
  const parameters = ['q', 'Q'].map((name) => ({ name, in: 'query', required: true, schema: { type: 'string' } }))
  const api = counting({ '/boxes/{id}': { get: { responses, parameters } } })
  assert.equal(api('GET', url('/boxes/a?q=1&Q=2'), undefined)[0], 200)
  assert.equal(api('GET', url('/boxes/a?q=1'), undefined)[0], 400)
  assert.equal(api('GET', url('/boxes/a?Q=2'), undefined)[0], 400)
})

test('a request broken off half way is not an error of the fake API', async () => {
  let handle: any
  const plugin: any = mockApi()
  plugin.configureServer({ middlewares: { use: (_: string, handler: unknown) => (handle = handler) } })
  const request = new Readable({ read: () => request.destroy(new Error('aborted')) })
  await handle(request, {}, (error: Error) => assert.fail(error))
})
