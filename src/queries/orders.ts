import { queryOptions, skipToken, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { Draft } from '@/domain/note'
import { answer, api, ApiError } from './api'
import type { components } from './api.gen'
import { useSave } from './useSave'

export type Order = components['schemas']['Order']
type NewOrder = { amountCents: number; discountPct: number; dueCents: number }
type Price = { amountCents: number | null; discountPct: number }

const missingAsNull = (error: unknown) => {
  if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null
  throw error
}

const readOrder = (orderId: string, signal?: AbortSignal) =>
  answer(api.GET('/orders/{orderId}', { params: { path: { orderId } }, signal: signal ?? null })).catch(missingAsNull)

const orderQuery = (orderId: string) => queryOptions({ queryKey: ['order', orderId], queryFn: ({ signal }) => readOrder(orderId, signal) })

export const useOrder = (orderId: string) => useQuery(orderQuery(orderId))

export const useQuote = ({ amountCents, discountPct }: Price, isNeeded: boolean) =>
  useQuery({
    enabled: isNeeded,
    queryKey: ['quote', amountCents, discountPct],
    queryFn: amountCents === null ? skipToken : ({ signal }) => answer(api.POST('/orders/quote', { body: { amountCents, discountPct }, signal })),
    select: (quote) => quote.amountCents,
  })

async function show(client: QueryClient, saved: Order) {
  const { queryKey } = orderQuery(saved.orderId)
  await client.cancelQueries({ queryKey })
  client.setQueryData(queryKey, saved)
}

type OrderSave<Content> = {
  action: string
  send: (content: Content, id: string) => Promise<Order>
  isIn: (order: Order, content: Content) => boolean
}

function useOrderSave<Content>(orderId: string, { action, send, isIn }: OrderSave<Content>) {
  const client = useQueryClient()
  return useSave({
    record: orderId,
    action,
    send,
    findSaved: async (content) => {
      const order = await readOrder(orderId)
      return order && isIn(order, content) ? order : null
    },
    onSaved: (saved) => show(client, saved),
    onRefused: () => client.invalidateQueries(orderQuery(orderId)),
  })
}

export const useNewOrder = (orderId: string) =>
  useOrderSave(orderId, {
    action: 'new',
    send: ({ amountCents, discountPct }: NewOrder, id) =>
      answer(api.POST('/orders', { params: { header: { 'Idempotency-Key': id } }, body: { orderId, amountCents, discountPct } })),
    isIn: ({ amountCents }, { dueCents }) => amountCents === dueCents,
  })

export const useOrderNote = (orderId: string) =>
  useOrderSave(orderId, {
    action: 'note',
    send: ({ text, version }: Draft & { version: string }, id) =>
      answer(
        api.PUT('/orders/{orderId}/note', {
          params: { path: { orderId }, header: { 'Idempotency-Key': id, 'If-Match': `"${version}"` } },
          body: { note: text },
        }),
      ),
    isIn: ({ note }, { text }) => note === text,
  })
