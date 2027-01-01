import { useSyncExternalStore } from 'react'
import {
  infiniteQueryOptions,
  keepPreviousData,
  notifyManager,
  queryOptions,
  skipToken,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import type { Draft } from '@/domain/orders/note'
import type { OrderFilter } from '@/domain/orders/orderFilter'
import { answer, api, ApiError } from './api'
import type { components, paths } from './api.gen'
import { useSave } from './useSave'

export type Order = components['schemas']['Order']
export type OrderRow = components['schemas']['OrderRow']
type OrderLists = InfiniteData<paths['/orders']['get']['responses'][200]['content']['application/json']>
type NewOrder = { amountCents: number; discountPct: number; dueCents: number }
type Price = { amountCents: number | null; discountPct: number }

const missingAsNull = (error: unknown) => {
  if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null
  throw error
}

const readOrder = (orderId: string, signal?: AbortSignal) =>
  answer(api.GET('/orders/{orderId}', { params: { path: { orderId } }, signal: signal ?? null })).catch(missingAsNull)

const fromHoverToClick = 5_000

const orderQuery = (orderId: string) =>
  queryOptions({ queryKey: ['order', orderId], queryFn: ({ signal }) => readOrder(orderId, signal), staleTime: fromHoverToClick, refetchOnWindowFocus: 'always' })

export const useOrder = (orderId: string) => useQuery(orderQuery(orderId))

export function prepareOrder(client: QueryClient, orderId: string) {
  client.prefetchQuery(orderQuery(orderId)).catch(reportError)
}

const lists = { queryKey: ['orders'] }

const orderListQuery = ({ q, invoice }: OrderFilter) =>
  infiniteQueryOptions({
    queryKey: [...lists.queryKey, q, invoice],
    queryFn: ({ pageParam, signal }) =>
      answer(api.GET('/orders', { params: { query: { ...(q && { q }), ...(invoice && { invoice }), ...(pageParam && { after: pageParam }) } }, signal })),
    initialPageParam: '',
    getNextPageParam: ({ next }) => next,
  })

const rowsOf = ({ pages }: OrderLists) => pages.flatMap(({ orders }) => orders)

export const useOrders = (filter: OrderFilter) => useInfiniteQuery({ ...orderListQuery(filter), placeholderData: keepPreviousData, select: rowsOf })

export function prepareOrders(client: QueryClient, filter: OrderFilter) {
  client.prefetchInfiniteQuery(orderListQuery(filter)).catch(reportError)
}

function listedOrder(client: QueryClient, orderId: string) {
  const readAt = (queryKey: QueryKey) => client.getQueryState(queryKey)?.dataUpdatedAt ?? 0
  return client
    .getQueriesData<OrderLists>(lists)
    .sort(([one], [other]) => readAt(other) - readAt(one))
    .flatMap(([, list]) => (list ? rowsOf(list) : []))
    .find((row) => row.orderId === orderId)
}

export function useListedOrder(orderId: string) {
  const client = useQueryClient()
  return useSyncExternalStore(
    (changed) => client.getQueryCache().subscribe(notifyManager.batchCalls(changed)),
    () => listedOrder(client, orderId),
  )
}

export const useQuote = ({ amountCents, discountPct }: Price, isNeeded: boolean) =>
  useQuery({
    enabled: isNeeded,
    staleTime: 0,
    queryKey: ['quote', amountCents, discountPct],
    queryFn: amountCents === null ? skipToken : ({ signal }) => answer(api.POST('/orders/quote', { body: { amountCents, discountPct }, signal })),
    select: (quote) => quote.amountCents,
  })

const rowOf = ({ orderId, amountCents, note, invoice }: Order): OrderRow => ({ orderId, amountCents, note, invoice })

const withRow = (list: OrderLists, row: OrderRow): OrderLists => ({
  ...list,
  pages: list.pages.map((page) => ({ ...page, orders: page.orders.map((old) => (old.orderId === row.orderId ? row : old)) })),
})

async function show(client: QueryClient, saved: Order) {
  const { queryKey } = orderQuery(saved.orderId)
  await Promise.all([client.cancelQueries({ queryKey }), client.cancelQueries(lists)])
  client.setQueryData(queryKey, saved)
  client.setQueriesData<OrderLists>(lists, (list) => list && withRow(list, rowOf(saved)))
  client.invalidateQueries(lists).catch(reportError)
}

type OrderSave<Content> = {
  action: string
  send: (content: Content, id: string) => Promise<Order>
  isIn: (order: Order, content: Content) => boolean
}

function useOrderSave<Content>(orderId: string, { action, send, isIn }: OrderSave<Content>) {
  const client = useQueryClient()
  return useSave({
    kind: 'order',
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
