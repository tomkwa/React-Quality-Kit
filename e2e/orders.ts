import { randomUUID } from 'node:crypto'
import type { APIRequestContext, Page } from '@playwright/test'
import { breakReadsOf, maxRetries } from './network.ts'
import { expect } from './test.ts'

export async function newOrder(request: APIRequestContext, orderId: string = randomUUID(), amountCents = 10_000) {
  const answer = await request.post('/api/orders', { headers: { 'Idempotency-Key': randomUUID() }, data: { orderId, amountCents }, maxRetries })
  expect(answer.status()).toBe(200)
  return orderId
}

export const readOrder = async (request: APIRequestContext, orderId: string) => (await request.get(`/api/orders/${orderId}`, { maxRetries })).json()

// Someone else saves the same order, with a number and a version of their own.
export async function someoneNotes(request: APIRequestContext, orderId: string, note: string) {
  const { version } = await readOrder(request, orderId)
  const headers = { 'Idempotency-Key': randomUUID(), 'If-Match': `"${version}"` }
  expect((await request.put(`/api/orders/${orderId}/note`, { headers, data: { note }, maxRetries })).status()).toBe(200)
}

export async function someoneCancels(request: APIRequestContext, orderId: string, reason: string) {
  const { version } = await readOrder(request, orderId)
  const headers = { 'Idempotency-Key': randomUUID(), 'If-Match': `"${version}"` }
  expect((await request.put(`/api/orders/${orderId}/cancellation`, { headers, data: { reason }, maxRetries })).status()).toBe(200)
}

export const breakReads = (page: Page, orderId: string, status: number) => breakReadsOf(page, `**/api/orders/${orderId}`, status)
