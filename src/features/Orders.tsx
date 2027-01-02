import { useId, useRef, useState, type RefObject } from 'react'
import { Link, linkOptions, useNavigate } from '@tanstack/react-router'
import { EmptyState } from '@/components/EmptyState'
import { InvoiceTag } from '@/components/InvoiceTag'
import { invoiceStates } from '@/components/InvoiceTag.texts'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Table, type Columns } from '@/components/ui/table'
import { Tag } from '@/components/ui/tag'
import { invoices } from '@/domain/invoice'
import { moneyIn } from '@/domain/money'
import { filterOf, longestSearch, type OrderFilter } from '@/domain/orderFilter'
import { orderMoney } from '@/domain/orderPrice'
import { useLanguage, useTexts } from '@/integrations/language'
import { useOrders, type OrderRow } from '@/queries/orders'
import { texts } from './Orders.texts'

type Query = ReturnType<typeof useOrders>

const linkTo = ({ orderId }: OrderRow) => linkOptions({ to: '/orders/$orderId', params: { orderId }, state: { listBefore: '/orders' } })

export function Orders({ filter }: { filter: OrderFilter }) {
  const t = useTexts(texts)
  const orders = useOrders(filter)
  const searchBox = useRef<HTMLInputElement>(null)
  const filters = useFilters(filter)
  const clear = () => {
    filters.clear()
    searchBox.current?.focus()
  }
  const columns = useColumns(orders.data?.sumCents)
  return (
    <main className="mx-auto flex h-[calc(100dvh-var(--header))] max-w-5xl flex-col gap-4 px-6 pt-6">
      <div className="flex min-h-7 items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">{t.title}</h1>
        {(orders.isPending || orders.isPlaceholderData) && <Notice tone="wait">{t.searching}</Notice>}
      </div>
      <Filters filter={filter} filters={filters} searchBox={searchBox} />
      <Result orders={orders} isFiltered={Boolean(filter.q ?? filter.invoice)} clear={clear} />
      {orders.data?.rows.length !== 0 && (
        <Table key={JSON.stringify(filter)} label={t.title} columns={columns} rows={orders.data?.rows ?? []} keyOf={(row) => row.orderId} linkTo={linkTo} more={orders} />
      )}
    </main>
  )
}

function useColumns(sumCents: number | undefined): Columns<OrderRow> {
  const t = useTexts(texts)
  const { money } = moneyIn(useLanguage())
  return [
    { kind: 'name', header: t.number, width: 12, cell: (row) => row.orderId, total: t.sum },
    { kind: 'number', header: t.amount, width: 9, cell: (row) => money(orderMoney(row.amountCents)), total: sumCents !== undefined && money(orderMoney(sumCents)) },
    { kind: 'text', header: t.invoice, width: 8, cell: (row) => (row.cancelled === null ? <InvoiceTag invoice={row.invoice} /> : <Tag tone="neutral">{t.cancelled}</Tag>) },
    { kind: 'text', header: t.note, width: 'rest', whenNarrow: 'underName', cell: (row) => row.note },
  ]
}

function useFilters(filter: OrderFilter) {
  const navigate = useNavigate()
  const [text, setText] = useState(filter.q ?? '')
  const show = (change: { q?: string; invoice?: string }) => {
    navigate({ to: '/orders', search: (now) => filterOf({ ...now, ...change }), replace: true }).catch(reportError)
  }
  const search = (q: string) => {
    setText(q)
    show({ q })
  }
  const clear = () => {
    setText('')
    show({ q: '', invoice: '' })
  }
  return { text, search, choose: (invoice: string) => show({ invoice }), clear }
}

type FiltersProps = { filter: OrderFilter; filters: ReturnType<typeof useFilters>; searchBox: RefObject<HTMLInputElement | null> }

function Filters({ filter, filters, searchBox }: FiltersProps) {
  const t = useTexts(texts)
  const language = useLanguage()
  const id = useId()
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
      <div className="grid gap-2">
        <Label htmlFor={`${id}q`}>{t.search}</Label>
        <Input
          ref={searchBox}
          id={`${id}q`}
          type="search"
          value={filters.text}
          autoComplete="off"
          maxLength={longestSearch}
          placeholder={t.searchHint}
          onChange={(event) => filters.search(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}invoice`}>{t.invoice}</Label>
        <Select
          id={`${id}invoice`}
          value={filter.invoice ?? ''}
          onChange={(event) => filters.choose(event.target.value)}
        >
          <option value="">{t.all}</option>
          {invoices.map((invoice) => (
            <option key={invoice} value={invoice}>
              {invoiceStates[invoice].name[language]}
            </option>
          ))}
        </Select>
      </div>
    </div>
  )
}

function Result({ orders, isFiltered, clear }: { orders: Query; isFiltered: boolean; clear: () => void }) {
  const t = useTexts(texts)
  if (orders.isFetchNextPageError) return <LoadProblem text={t.noMore} query={{ isFetching: orders.isFetching, refetch: orders.fetchNextPage }} />
  if (orders.isError) return <LoadProblem text={orders.data ? t.notRefreshed : t.notLoaded} query={orders} />
  if (orders.data?.rows.length !== 0 || orders.isPlaceholderData) return null
  return isFiltered ? <NothingFound clear={clear} /> : <NothingYet />
}

function NothingFound({ clear }: { clear: () => void }) {
  const t = useTexts(texts)
  return (
    <EmptyState
      kind="nothingFound"
      title={t.nothingFound}
      action={
        <Button type="button" variant="outline" size="lg" onClick={clear}>
          {t.clear}
        </Button>
      }
    >
      {t.searchedIn}
    </EmptyState>
  )
}

function NothingYet() {
  const t = useTexts(texts)
  return (
    <EmptyState
      kind="nothingYet"
      title={t.nothingYet}
      action={
        <Link to="/" className="flex min-h-11 items-center underline underline-offset-4">
          {t.addFirst}
        </Link>
      }
    >
      {t.willBeHere}
    </EmptyState>
  )
}
