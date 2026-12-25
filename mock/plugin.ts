import { text } from 'node:stream/consumers'
import type { Plugin } from 'vite'
import { answer } from './handlers.ts'

export const mockApi = (): Plugin => ({
  name: 'mock-api',
  configureServer(server) {
    server.middlewares.use('/api', async (request, response, next) => {
      try {
        const [status, body] = answer(`${request.method} ${request.url}`, JSON.parse((await text(request)) || 'null'))
        response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
      } catch (error) {
        next(error)
      }
    })
  },
})
