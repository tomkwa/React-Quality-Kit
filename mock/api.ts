import { isDeepStrictEqual } from 'node:util'
import { Ajv2020 } from 'ajv/dist/2020.js'

type Answer = [number, object]
type Session<State> = { state: State; accepted: Map<string, number>; saves: Map<string, { content: string; document: string }> }
export type Request<State> = { params: Record<string, string>; query: URLSearchParams; body: any; state: State; all?: any; versionOf: (document: string) => string }

const pointer = (keys: string[]) => keys.map((key) => '/' + encodeURIComponent(key.replaceAll('~', '~0').replaceAll('/', '~1'))).join('')
const json = ['content', 'application/json', 'schema']
const isReadable = (pathname: string) => {
  try {
    return Boolean(decodeURIComponent(pathname))
  } catch {
    return false
  }
}

// Keeps the agreement with the real API. Like there, the first number of a version counts the saves that changed the document. A handler only says what a read shows and what a write changes:
// a write returns nothing when it is done, or the code of the rule that refused it. A list adds versionOf('/orders/7') to each document in it.
export function createApi<State>(contract: any, createState: () => State, answer: (route: string, request: Request<State>) => object | string | undefined) {
  const ajv = new Ajv2020({ strict: false }).addSchema(contract, 'api')
  const fits = (keys: string[], value: unknown) => ajv.validate({ $ref: `api#${pointer(keys)}` }, value)

  // Every browser test names its own session, so tests running side by side never share data.
  const sessions = new Map<string, Session<State>>()
  function sessionOf(name: string) {
    const session = sessions.get(name) ?? { state: createState(), accepted: new Map(), saves: new Map() }
    sessions.set(name, session)
    return session
  }

  function find(method: string, pathname: string) {
    for (const [path, operations] of Object.entries<any>(contract.paths)) {
      const pattern = path.split(/\{(\w+)\}/).map((part, index) => (index % 2 ? `(?<${part}>[^/]+)` : part.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      const match = new RegExp(`^${pattern.join('')}$`).exec(pathname)
      const operation = match && operations[method.toLowerCase()]
      if (operation) return { path, operation, keys: ['paths', path, method.toLowerCase()], params: Object.fromEntries(Object.entries(match.groups ?? {}).map(([name, value]) => [name, decodeURIComponent(value)])) }
    }
    return undefined
  }
  type Found = NonNullable<ReturnType<typeof find>>

  const at = (place: string[]) => place.reduce((node: any, key) => node[key], contract)

  // What the whole address asks for also counts. An operation can ask for the same thing in its own way.
  function parametersOf({ path, operation, keys }: Found) {
    const listed = (owner: string[], list: object[] = []) => list.map((_, index) => [...owner, 'parameters', String(index)])
    const places = [...listed(['paths', path], contract.paths[path].parameters), ...listed(keys, operation.parameters)].map((place) => at(place).$ref?.slice(2).split('/') ?? place)
    const nameOf = ({ in: source, name }: { in: string; name: string }) => `${source} ${source === 'header' ? name.toLowerCase() : name}`
    return [...new Map<string, string[]>(places.map((place) => [nameOf(at(place)), place])).values()]
  }

  function isValid(found: Found, query: URLSearchParams, headers: Record<string, unknown>, body: unknown) {
    const { operation, keys, params } = found
    const sources: Record<string, (name: string) => unknown> = { path: (name) => params[name], query: (name) => query.get(name) ?? undefined, header: (name) => headers[name.toLowerCase()] }
    const good = parametersOf(found).every((place) => {
      const { name, in: source, required } = at(place)
      const value = sources[source]?.(name)
      return value === undefined ? !required : fits([...place, 'schema'], value)
    })
    return good && (!operation.requestBody || fits([...keys, 'requestBody', ...json], body))
  }

  // An address belongs to the document it starts with: /orders/7/note to /orders/7. A new order gets the address it will be read from.
  function documentOf({ path, params }: Found, body: any) {
    const parts = path.split('/')
    const end = parts.findIndex((part) => part.startsWith('{'))
    if (end > 0) return [...parts.slice(0, end), encodeURIComponent(params[parts[end]!.slice(1, -1)]!)].join('/')
    const id = Object.keys(contract.paths).find((other) => other.startsWith(`${path}/{`) && !other.includes('/', path.length + 1))?.slice(path.length + 2, -1)
    if (!id) throw new Error(`The contract has no address to read what ${path} creates`)
    return `${path}/${encodeURIComponent(body[id])}`
  }

  function checked({ operation, path, keys }: Found, data: object, version: string): Answer {
    const place = [...keys, 'responses', '200', ...json]
    const full = fits(place, data) ? data : { ...data, version }
    if (!fits(place, full)) throw new Error(`The answer of ${path} breaks the contract: ${ajv.errorsText()} ${JSON.stringify(operation.responses)}`)
    return [200, full]
  }

  return function respond(method: string, url: URL, body: unknown, name = '', headers: Record<string, unknown> = {}): Answer {
    const { pathname, searchParams: query } = url
    if (!isReadable(pathname)) return [400, { error: 'INVALID_REQUEST' }]
    const session = sessionOf(name)
    const found = find(method, pathname)
    if (!found) return [404, { error: 'NOT_FOUND' }]
    if (!isValid(found, query, headers, body)) return [400, { error: 'INVALID_REQUEST' }]
    const { path, operation, params } = found
    const versionOf = (document: string) => `${session.accepted.get(document) ?? 0}.0`
    const show = (place: Found, asked: unknown): Answer => {
      const data = answer(`${place.keys[2]!.toUpperCase()} ${place.path}`, { params: place.params, query, body: asked, state: structuredClone(session.state), versionOf })
      return data && typeof data === 'object' ? checked(place, data, versionOf(place.path.includes('{') ? documentOf(place, asked) : '')) : [404, { error: 'NOT_FOUND' }]
    }
    if (method === 'GET' || operation['x-writes-nothing']) return show(found, body)

    // The request of the write has been checked above. Reading its document is not another request.
    const read = (document: string): Answer => {
      const place = find('GET', document)
      return place ? show(place, undefined) : [404, { error: 'NOT_FOUND' }]
    }
    const readSaved = (document: string): Answer => {
      const now = read(document)
      return now[0] === 404 ? [410, { error: 'GONE' }] : now
    }
    const id = String(headers['idempotency-key'])
    const content = JSON.stringify([method, pathname, url.search, headers['if-match'], body])
    const earlier = session.saves.get(id)
    if (earlier) return earlier.content === content ? readSaved(earlier.document) : [409, { error: 'SAVE_ID_REUSED' }]
    const document = documentOf(found, body)
    if (path.includes('{')) {
      const seen = read(document)
      if (seen[0] !== 200) return seen
      if (headers['if-match'] !== `"${versionOf(document)}"`) return [412, { error: 'CHANGED' }]
    }
    const state = structuredClone(session.state)
    const refusal = answer(`${method} ${path}`, { params, query, body, state, versionOf })
    if (typeof refusal === 'string') return [409, { error: refusal }]
    if (!isDeepStrictEqual(state, session.state)) session.accepted.set(document, (session.accepted.get(document) ?? 0) + 1)
    session.state = state
    session.saves.set(id, { content, document })
    return readSaved(document)
  }
}
