import { skipToken, useQuery } from '@tanstack/react-query'
import { trim } from '@/domain/draft'
import { parseCents } from '@/domain/money'
import { allDrafts } from '@/integrations/drafts'
import { answer, api } from './api'
import type { components } from './api.gen'
import { useSave } from './useSave'

export type Order = components['schemas']['Order']

export function useQuote({ amountCents, discountPct }: { amountCents: number | null; discountPct: number }) {
  return useQuery({
    queryKey: ['quote', amountCents, discountPct],
    queryFn:
      amountCents === null
        ? skipToken
        : ({ signal }) => answer(api.POST('/orders/quote', { body: { amountCents, discountPct }, signal })),
    select: (quote) => quote.amountCents,
    placeholderData: (previous) => (amountCents === null ? undefined : previous),
  })
}

const order = (orderId: string) => ({
  document: `orders/${orderId}`,
  load: (signal: AbortSignal) => api.GET('/orders/{orderId}', { params: { path: { orderId } }, signal }),
})

const emptyOrder = { price: '', discount: '0' }

export const useNewOrder = (orderId: string) =>
  useSave({
    ...order(orderId),
    action: 'new',
    creates: true,
    fields: () => emptyOrder,
    send: ({ price, discount }, header) =>
      api.POST('/orders', { params: { header }, body: { orderId, amountCents: parseCents(price) ?? 0, discountPct: Number(discount) } }),
  })

export const useOrderNote = (orderId: string) =>
  useSave({
    ...order(orderId),
    action: 'note',
    fields: ({ note }) => ({ note }),
    send: ({ note }, header) => api.PUT('/orders/{orderId}/note', { params: { path: { orderId }, header }, body: { note } }),
  })

export const unfinishedOrder = () =>
  allDrafts().flatMap(({ name, draft }) => (trim(draft, emptyOrder) && /^orders\/(.+)\/new$/.exec(name)?.[1]) || [])[0]
