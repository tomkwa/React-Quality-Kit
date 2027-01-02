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
import type { Draft } from '@/domain/note'
import type { OrderFilter } from '@/domain/orderFilter'
import { answer, api, missingAsNull, type ApiError } from './api'
import type { components, paths } from './api.gen'
import { useSave } from './useSave'

export type Order = components['schemas']['Order']
export type OrderRow = components['schemas']['OrderRow']
export type Change = components['schemas']['Change']
type OrderLists = InfiniteData<paths['/orders']['get']['responses'][200]['content']['application/json']>
type NewOrder = { amountCents: number; discountPct: number; dueCents: number }
type Price = { amountCents: number | null; discountPct: number }

const readOrder = (orderId: string, signal?: AbortSignal) =>
  answer(api.GET('/orders/{orderId}', { params: { path: { orderId } }, signal: signal ?? null })).catch(missingAsNull)

const fromHoverToClick = 5_000

const orderQuery = (orderId: string) =>
  queryOptions({ queryKey: ['order', orderId], queryFn: ({ signal }) => readOrder(orderId, signal), staleTime: fromHoverToClick, refetchOnWindowFocus: 'always' })

export const useOrder = (orderId: string) => useQuery(orderQuery(orderId))

export function prepareOrder(client: QueryClient, orderId: string) {
  client.prefetchQuery(orderQuery(orderId)).catch(reportError)
}

const historyQuery = (orderId: string) =>
  queryOptions({
    queryKey: ['order', orderId, 'history'],
    queryFn: ({ signal }) => answer(api.GET('/orders/{orderId}/history', { params: { path: { orderId } }, signal })),
    staleTime: fromHoverToClick,
    refetchOnWindowFocus: 'always',
    select: ({ changes }) => changes,
  })

export const useOrderHistory = (orderId: string) => useQuery(historyQuery(orderId))

export function prepareOrderHistory(client: QueryClient, orderId: string) {
  client.prefetchQuery(historyQuery(orderId)).catch(reportError)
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

const listOf = (list: OrderLists) => ({ rows: rowsOf(list), sumCents: list.pages.at(-1)?.sumCents })

export const useOrders = (filter: OrderFilter) => useInfiniteQuery({ ...orderListQuery(filter), placeholderData: keepPreviousData, select: listOf })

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

const rowOf = ({ orderId, amountCents, note, invoice, cancelled }: Order): OrderRow => ({ orderId, amountCents, note, invoice, cancelled })

const counted = ({ amountCents, cancelled }: OrderRow) => (cancelled === null ? amountCents : 0)

function withRow(list: OrderLists, row: OrderRow): OrderLists {
  const before = rowsOf(list).find(({ orderId }) => orderId === row.orderId)
  if (!before) return list
  const added = counted(row) - counted(before)
  return { ...list, pages: list.pages.map((page) => ({ ...page, sumCents: page.sumCents + added, orders: page.orders.map((old) => (old === before ? row : old)) })) }
}

async function show(client: QueryClient, saved: Order) {
  const { queryKey } = orderQuery(saved.orderId)
  await Promise.all([client.cancelQueries({ queryKey }), client.cancelQueries(lists)])
  client.setQueryData(queryKey, saved)
  client.setQueriesData<OrderLists>(lists, (list) => list && withRow(list, rowOf(saved)))
  client.invalidateQueries(lists).catch(reportError)
  client.invalidateQueries(historyQuery(saved.orderId)).catch(reportError)
}

async function checkAfterRefusal(client: QueryClient, orderId: string, { status }: ApiError) {
  const { queryKey } = orderQuery(orderId)
  const isRemoved = status === 410
  if (isRemoved) {
    client.setQueryData(queryKey, null)
    client.invalidateQueries(lists).catch(reportError)
    return
  }
  client.invalidateQueries(historyQuery(orderId)).catch(reportError)
  await client.invalidateQueries({ queryKey, exact: true })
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
    onRefused: (refusal) => checkAfterRefusal(client, orderId, refusal),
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

export const useOrderCancellation = (orderId: string) =>
  useOrderSave(orderId, {
    action: 'cancel',
    send: ({ reason, version }: { reason: string; version: string }, id) =>
      answer(
        api.PUT('/orders/{orderId}/cancellation', {
          params: { path: { orderId }, header: { 'Idempotency-Key': id, 'If-Match': `"${version}"` } },
          body: { reason },
        }),
      ),
    isIn: ({ cancelled }, { reason }) => cancelled === reason,
  })
