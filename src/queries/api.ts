import createClient from 'openapi-fetch'
import type { paths } from './api.gen'

export const api = createClient<paths>({ baseUrl: '/api' })

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code)
  }
}

export function apiError(status: number, body: unknown) {
  return typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
    ? new ApiError(status, body.error)
    : new ApiError(status, 'UNKNOWN')
}
