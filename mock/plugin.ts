import { readFileSync } from 'node:fs'
import { text } from 'node:stream/consumers'
import type { Connect, Plugin } from 'vite'
import { createApi } from './api.ts'
import { answer, createState } from './handlers.ts'

const contract = JSON.parse(readFileSync(new URL('../contract/openapi.json', import.meta.url), 'utf8'))
export const respond = createApi(contract, createState, answer)

function parse(body: string): unknown {
  try {
    return JSON.parse(body)
  } catch {
    return undefined
  }
}

export function mockApi(path = '/api', answerTo: typeof respond = respond): Plugin {
  const install = ({ middlewares }: { middlewares: Connect.Server }) => {
    middlewares.use(path, async (request, response, next) => {
      try {
        // A page that left half way needs no answer. Vite would show the broken request as an error on every open page.
        const sent = await text(request).catch(() => null)
        if (sent === null) return
        const url = new URL(request.url ?? '/', 'http://mock')
        const [status, body] = answerTo(request.method ?? 'GET', url, parse(sent), String(request.headers['x-mock-session'] ?? ''), request.headers)
        response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
      } catch (error) {
        next(error)
      }
    })
  }
  return { name: `mock-api:${path}`, configureServer: install, configurePreviewServer: install }
}
