import { useId, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { invoiceNames } from '@/domain/invoice'
import { money } from '@/domain/money'
import { filterOf, longestSearch, type OrderFilter } from '@/domain/orderFilter'
import { useCameFrom } from '@/integrations/useCameFrom'
import { useRows } from '@/integrations/useRows'
import { useOrders, type OrderRow } from '@/queries/orders'

type Query = ReturnType<typeof useOrders>

export function Orders({ filter }: { filter: OrderFilter }) {
  const orders = useOrders(filter)
  return (
    <main className="mx-auto flex h-[calc(100dvh-var(--header))] max-w-5xl flex-col gap-4 px-6 pt-6">
      <div className="flex min-h-7 items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Zamówienia</h1>
        {(orders.isPending || orders.isPlaceholderData) && <Notice tone="wait">Szukam…</Notice>}
      </div>
      <Filters filter={filter} />
      <Result orders={orders} />
      {orders.data && <Rows key={JSON.stringify(filter)} filter={filter} rows={orders.data} orders={orders} />}
    </main>
  )
}

function Filters({ filter }: { filter: OrderFilter }) {
  const id = useId()
  const navigate = useNavigate()
  const [text, setText] = useState(filter.q ?? '')
  const show = (change: { q: string } | { invoice: string }) => {
    navigate({ to: '/orders', search: (now) => filterOf({ ...now, ...change }), replace: true }).catch(reportError)
  }
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
      <div className="grid gap-2">
        <Label htmlFor={`${id}q`}>Szukaj</Label>
        <Input
          id={`${id}q`}
          type="search"
          value={text}
          autoComplete="off"
          maxLength={longestSearch}
          placeholder="Numer albo słowo z notatki"
          onChange={(event) => {
            setText(event.target.value)
            show({ q: event.target.value })
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}invoice`}>Faktura</Label>
        <select
          id={`${id}invoice`}
          value={filter.invoice ?? ''}
          onChange={(event) => show({ invoice: event.target.value })}
          className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
        >
          <option value="">Wszystkie</option>
          {Object.entries(invoiceNames).map(([invoice, name]) => (
            <option key={invoice} value={invoice}>
              {name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

function Result({ orders }: { orders: Query }) {
  if (orders.isFetchNextPageError) return <LoadProblem text="Nie udało się wczytać dalszych zamówień." query={{ isFetching: orders.isFetching, refetch: orders.fetchNextPage }} />
  if (orders.isError) return <LoadProblem text={orders.data ? 'Nie udało się odświeżyć listy. Widzisz poprzednią.' : 'Nie udało się wczytać zamówień.'} query={orders} />
  return orders.data?.length === 0 && !orders.isPlaceholderData && <p className="text-muted-foreground">Nie ma takich zamówień.</p>
}

function Rows({ filter, rows, orders }: { filter: OrderFilter; rows: OrderRow[]; orders: Query }) {
  const cameFrom = useCameFrom()
  const { setFrame, visible, firstInView, height } = useRows({
    id: 'orders',
    count: rows.length,
    rowHeight: 56,
    canLoadMore: orders.hasNextPage && !orders.isFetching && !orders.isFetchNextPageError,
    loadMore: () => {
      orders.fetchNextPage().catch(reportError)
    },
  })
  return (
    <div ref={setFrame} data-scroll-restoration-id="orders" aria-busy={orders.isPlaceholderData} className="min-h-0 flex-1 overflow-y-auto border-t aria-busy:opacity-60">
      <ul aria-label="Zamówienia" className="relative" style={{ height }}>
        {visible.map(({ index, start }) => {
          const row = rows[index]
          return (
            row && (
              <li
                key={row.orderId}
                aria-posinset={index + 1}
                aria-setsize={orders.hasNextPage ? -1 : rows.length}
                className="absolute inset-x-0 top-0 h-14 border-b"
                style={{ transform: `translateY(${start}px)` }}
              >
                <Link
                  to="/orders/$orderId"
                  params={{ orderId: row.orderId }}
                  state={{ listFilter: filter }}
                  tabIndex={index < firstInView ? -1 : undefined}
                  data-last-opened={cameFrom === `/orders/${encodeURIComponent(row.orderId)}` || undefined}
                  className={rowLook}
                >
                  <Cells row={row} />
                </Link>
              </li>
            )
          )
        })}
      </ul>
    </div>
  )
}

const rowLook =
  'grid h-full grid-cols-[minmax(0,1fr)_6rem_7rem] items-center gap-4 px-3 outline-none hover:bg-muted focus:bg-muted focus-visible:inset-ring-2 focus-visible:inset-ring-ring sm:grid-cols-[10rem_8rem_8rem_minmax(0,1fr)]'

const Cells = ({ row }: { row: OrderRow }) => (
  <>
    <span className="truncate font-medium">{row.orderId}</span>
    <span className="text-right tabular-nums">{money(row.amountCents)}</span>
    <span>{invoiceNames[row.invoice]}</span>
    <span className="truncate text-muted-foreground max-sm:hidden">{row.note}</span>
  </>
)
