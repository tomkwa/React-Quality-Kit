import { readFileSync } from 'node:fs'
import { text } from 'node:stream/consumers'
import { Ajv2020 } from 'ajv/dist/2020.js'
import type { Plugin } from 'vite'
import { answer, createState, type State } from './handlers.ts'

const contract = JSON.parse(readFileSync(new URL('../contract/openapi.json', import.meta.url), 'utf8'))
const ajv = new Ajv2020({ strict: false }).addSchema(contract, 'api')
const pointer = (key: string) => encodeURIComponent(key.replaceAll('~', '~0').replaceAll('/', '~1'))

// Every browser test names its own session, so tests running side by side never share data.
const sessions = new Map<string, State>()

function stateOf(session: string) {
  const state = sessions.get(session) ?? createState()
  sessions.set(session, state)
  return state
}

export function respond(method: string, url: URL, body: unknown, session = ''): [number, object] {
  const { pathname, searchParams: query } = url
  for (const [path, operations] of Object.entries<any>(contract.paths)) {
    const match = new RegExp(`^${path.replaceAll(/\{(\w+)\}/g, '(?<$1>[^/]+)')}$`).exec(pathname)
    const operation = match && operations[method.toLowerCase()]
    if (!operation) continue
    const schema = `api#/paths/${pointer(path)}/${method.toLowerCase()}/requestBody/content/${pointer('application/json')}/schema`
    if (operation.requestBody && !ajv.validate({ $ref: schema }, body)) return [400, { error: 'INVALID_REQUEST' }]
    const params = Object.fromEntries(Object.entries(match.groups ?? {}).map(([name, value]) => [name, decodeURIComponent(value)]))
    return answer(`${method} ${path}`, { params, query, body, state: stateOf(session) })
  }
  return [404, { error: 'NOT_FOUND' }]
}

export const mockApi = (): Plugin => ({
  name: 'mock-api',
  configureServer(server) {
    server.middlewares.use('/api', async (request, response, next) => {
      try {
        const url = new URL(request.url ?? '/', 'http://mock')
        const [status, body] = respond(request.method ?? 'GET', url, JSON.parse((await text(request)) || 'null'), String(request.headers['x-mock-session'] ?? ''))
        response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
      } catch (error) {
        next(error)
      }
    })
  },
})
