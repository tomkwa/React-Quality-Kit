import createClient from 'openapi-fetch'
import { fetchInTime } from '@/integrations/fetchInTime'
import type { paths } from './api.gen'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code)
  }
}

export const isRefusal = (error: unknown): error is ApiError => error instanceof ApiError && error.status < 500

export const missingAsNull = (error: unknown) => {
  if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null
  throw error
}

const codeOf = (body: unknown) =>
  typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' ? body.error : 'UNKNOWN'

export const api = createClient<paths>({ baseUrl: '/api', fetch: fetchInTime })

api.use({
  async onResponse({ response }) {
    if (!response.ok) throw new ApiError(response.status, codeOf(await response.json().catch(() => null)))
  },
})

export async function answer<Data>(call: Promise<{ data?: Data }>) {
  const { data } = await call
  if (data === undefined) throw new Error('Empty answer')
  return data
}
