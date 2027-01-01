import { useId, useState } from 'react'
import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { RowList } from '@/components/RowList'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { invoices } from '@/domain/orders/invoice'
import { moneyIn } from '@/domain/money'
import { filterOf, longestSearch, type OrderFilter } from '@/domain/orders/orderFilter'
import { useLanguage, useTexts } from '@/integrations/language'
import { useCameFrom } from '@/integrations/useCameFrom'
import { useOrders, type OrderRow } from '@/queries/orders'
import { texts } from './Orders.texts'

type Query = ReturnType<typeof useOrders>

const linkTo = ({ orderId }: OrderRow) => ({ to: '/orders/$orderId', params: { orderId } }) as const

export function Orders({ filter }: { filter: OrderFilter }) {
  const t = useTexts(texts)
  const orders = useOrders(filter)
  const cameFrom = useCameFrom()
  const router = useRouter()
  const pathOf = (row: OrderRow) => router.buildLocation(linkTo(row)).pathname
  return (
    <main className="mx-auto flex h-[calc(100dvh-var(--header))] max-w-5xl flex-col gap-4 px-6 pt-6">
      <div className="flex min-h-7 items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">{t.title}</h1>
        {(orders.isPending || orders.isPlaceholderData) && <Notice tone="wait">{t.searching}</Notice>}
      </div>
      <Filters filter={filter} />
      <Result orders={orders} />
      {orders.data && (
        <RowList key={JSON.stringify(filter)} label={t.title} rows={orders.data} pathOf={pathOf} cameFrom={cameFrom} query={orders}>
          {(row, link) => (
            <Link {...link} {...linkTo(row)} state={{ listBefore: '/orders' }} className={rowLook}>
              <Cells row={row} />
            </Link>
          )}
        </RowList>
      )}
    </main>
  )
}

function Filters({ filter }: { filter: OrderFilter }) {
  const t = useTexts(texts)
  const id = useId()
  const navigate = useNavigate()
  const [text, setText] = useState(filter.q ?? '')
  const show = (change: { q: string } | { invoice: string }) => {
    navigate({ to: '/orders', search: (now) => filterOf({ ...now, ...change }), replace: true }).catch(reportError)
  }
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
      <div className="grid gap-2">
        <Label htmlFor={`${id}q`}>{t.search}</Label>
        <Input
          id={`${id}q`}
          type="search"
          value={text}
          autoComplete="off"
          maxLength={longestSearch}
          placeholder={t.searchHint}
          onChange={(event) => {
            setText(event.target.value)
            show({ q: event.target.value })
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}invoice`}>{t.invoice}</Label>
        <Select
          id={`${id}invoice`}
          value={filter.invoice ?? ''}
          onChange={(event) => show({ invoice: event.target.value })}
        >
          <option value="">{t.all}</option>
          {invoices.map((invoice) => (
            <option key={invoice} value={invoice}>
              {t.invoices[invoice]}
            </option>
          ))}
        </Select>
      </div>
    </div>
  )
}

function Result({ orders }: { orders: Query }) {
  const t = useTexts(texts)
  if (orders.isFetchNextPageError) return <LoadProblem text={t.noMore} query={{ isFetching: orders.isFetching, refetch: orders.fetchNextPage }} />
  if (orders.isError) return <LoadProblem text={orders.data ? t.notRefreshed : t.notLoaded} query={orders} />
  return orders.data?.length === 0 && !orders.isPlaceholderData && <p className="text-muted-foreground">{t.none}</p>
}

const rowLook =
  'grid h-full grid-cols-[minmax(0,1fr)_6rem_7rem] items-center gap-4 px-3 outline-none hover:bg-muted focus:bg-muted focus-visible:inset-ring-2 focus-visible:inset-ring-ring sm:grid-cols-[10rem_8rem_8rem_minmax(0,1fr)]'

function Cells({ row }: { row: OrderRow }) {
  const t = useTexts(texts)
  const { money } = moneyIn(useLanguage())
  return (
    <>
      <span className="truncate font-medium">{row.orderId}</span>
      <span className="text-right tabular-nums">{money(row.amountCents)}</span>
      <span>{t.invoices[row.invoice]}</span>
      <span className="truncate text-muted-foreground max-sm:hidden">{row.note}</span>
    </>
  )
}
