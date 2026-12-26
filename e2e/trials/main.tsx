import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, RouterProvider, useRouter, useSearch } from '@tanstack/react-router'
import { createRoot } from 'react-dom/client'
import { SaveButton } from '@/components/SaveButton'
import { SaveForm, SaveSection } from '@/components/SaveForm'
import { Unfinished } from '@/components/Unfinished'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { money } from '@/domain/money'
import '@/index.css'
import { openDrafts } from '@/integrations/drafts'
import { answer, api } from '@/queries/api'
import { useSave } from '@/queries/useSave'
import type { createState } from './api.ts'

// Small screens for the kinds of saves the template itself does not have.
const trials: any = api
const params = { path: { id: '1' } }
type Stored = ReturnType<typeof createState>
type Loaded<Name extends keyof Stored> = Promise<{ data?: Stored[Name] & { version: string } }>

// A refund changes the order. Its fields start empty and depend on what was bought.
function Refund() {
  const form = useSave({
    document: 'trials/orders/1',
    action: 'refund',
    load: (signal): Loaded<'order'> => trials.GET('/trials/orders/{id}', { params, signal }),
    fields: ({ items }) => Object.fromEntries(items.map(({ id }) => [id, ''])),
    send: (counts, header) =>
      trials.POST('/trials/orders/{id}/refunds', { params: { ...params, header }, body: Object.fromEntries(Object.entries(counts).map(([id, count]) => [id, Number(count)])) }),
  })
  const items = form.doc?.items ?? []
  const counts = form.values ?? {}
  const total = items.reduce((sum, { id, priceCents }) => sum + Number(counts[id]) * priceCents, 0)
  const texts = {
    title: 'Zwrot',
    what: 'zwrot',
    once: 'pieniądze nie wyjdą drugi raz',
    labels: Object.fromEntries(items.map(({ id, name }) => [id, name])),
    refusals: { TOO_MANY: 'Tylu sztuk już nie ma do zwrotu. Zmniejsz liczbę.' },
  }
  return (
    <SaveForm form={form} texts={texts} blocked={!(total > 0) && 'Wybierz sztuki do zwrotu'} amount={total > 0 ? money(total) : undefined}>
      {({ doc, field }) => (
        <>
          {doc.items.map(({ id, left }) => (
            <div key={id}>{field(id, (control) => <Input {...control} inputMode="numeric" />, { hint: `Zostało ${left} szt.` })}</div>
          ))}
          <output aria-label="Kwota zwrotu">{money(total)}</output>
        </>
      )}
    </SaveForm>
  )
}

// One click sends what `fields` says it would do now. There is nothing to type.
function Shipping() {
  const form = useSave({
    document: 'trials/shipments/1',
    action: 'shipped',
    isAction: true,
    load: (signal): Loaded<'shipment'> => trials.GET('/trials/shipments/{id}', { params, signal }),
    fields: ({ isShipped }) => ({ next: isShipped ? 'waiting' : 'shipped' }),
    send: ({ next }, header) => trials.PUT('/trials/shipments/{id}/shipped', { params: { ...params, header }, body: { isShipped: next === 'shipped' } }),
  })
  const all = useQuery({ queryKey: ['shipments'], queryFn: ({ signal }) => answer<{ shipped: number }>(trials.GET('/trials/shipments', { signal })) })
  const texts = { title: 'Wysyłka', what: 'status wysyłki', submit: form.doc?.isShipped ? 'Cofnij wysyłkę' : 'Oznacz jako wysłane', labels: { next: 'Status' } }
  return (
    <SaveForm form={form} texts={texts}>
      {({ doc }) => (
        <p>
          {doc.isShipped ? 'Paczka wysłana' : 'Paczka czeka'} · {doc.place} · Wysłane razem: {all.data?.shipped}
        </p>
      )}
    </SaveForm>
  )
}

const categories: Record<string, string> = { mug: 'Kubki', coffee: 'Kawa' }
const allSizes = ['S', 'M', 'L']
const productTexts = {
  title: 'Produkt',
  what: 'produkt',
  labels: { category: 'Kategoria', isVisible: 'Widoczny w sklepie', sizes: 'Rozmiary' },
  show: {
    category: (value: string) => categories[value] ?? value,
    isVisible: (value: string) => (value === 'yes' ? 'Tak' : 'Nie'),
    sizes: (value: string) => value.replaceAll(',', ', ') || 'żaden',
  },
}

// A choice, a switch and a list of checkboxes.
function ProductForm() {
  const form = useSave({
    document: 'trials/products/1',
    action: 'edit',
    load: (signal): Loaded<'product'> => trials.GET('/trials/products/{id}', { params, signal }),
    fields: ({ category, isVisible, sizes }) => ({ category, isVisible: isVisible ? 'yes' : 'no', sizes: sizes.join() }),
    send: ({ category, isVisible, sizes }, header) =>
      trials.PUT('/trials/products/{id}', { params: { ...params, header }, body: { category, isVisible: isVisible === 'yes', sizes: sizes ? sizes.split(',') : [] } }),
  })
  return (
    <SaveForm form={form} texts={productTexts}>
      {({ field }) => (
        <>
          {field('category', (control) => (
            <select {...control} className="h-11 rounded-lg border px-2.5">
              {Object.entries(categories).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          ))}
          {field('isVisible', ({ value, ...control }, set) => (
            <input {...control} type="checkbox" role="switch" className="size-11" checked={value === 'yes'} onChange={(event) => set(event.target.checked ? 'yes' : 'no')} />
          ))}
          {field(
            'sizes',
            ({ value, onChange, id, ...group }, set) => (
              <div role="group" {...group} className="flex gap-4">
                {allSizes.map((size) => (
                  <label key={size} className="flex min-h-11 min-w-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={value.split(',').includes(size)}
                      onChange={({ target }) => set(allSizes.filter((one) => (one === size ? target.checked : value.split(',').includes(one))).join())}
                    />
                    {size}
                  </label>
                ))}
              </div>
            ),
            { isGroup: true },
          )}
        </>
      )}
    </SaveForm>
  )
}

type Parcel = Stored['parcels'][number] & { version: string }
const parcel = (id: string) => ({
  document: `trials/parcels/${id}`,
  load: (signal: AbortSignal): Promise<{ data?: Parcel }> => trials.GET('/trials/parcels/{id}', { params: { path: { id } }, signal }),
})
const put = (id: string, what: string, header: object, body: object) => trials.PUT(`/trials/parcels/{id}/${what}`, { params: { path: { id }, header }, body })

// A row gives the document it already has. Without it the button loads its own.
function SentButton({ id, row, blocked = false }: { id: string; row?: Parcel; blocked?: string | false }) {
  const form = useSave({
    ...parcel(id),
    loaded: row,
    action: 'sent',
    isAction: true,
    fields: ({ isSent }) => ({ done: isSent ? 'yes' : 'no' }),
    send: ({ done }, header) => put(id, 'sent', header, { isSent: done === 'yes' }),
  })
  return <SaveButton form={form} blocked={blocked} texts={{ title: `Paczka ${id}`, what: 'wysyłkę', submit: 'Oznacz jako wysłane', done: 'Wysłane', undo: 'Cofnij', refusals: { NO_CITY: 'Brakuje miasta. Uzupełnij adres.' } }} />
}

const filters: Record<string, { name: string; fits: (parcel: Parcel) => boolean }> = {
  all: { name: 'Wszystkie', fits: () => true },
  waiting: { name: 'Do wysłania', fits: ({ isSent }) => !isSent },
  sent: { name: 'Tylko wysłane', fits: ({ isSent }) => isSent },
}
const useAddress = () => useSearch({ strict: false }) as { screen?: string; show?: string; id?: string }
const addressOf = (search: Record<string, string>) => `/e2e/trials/?${new URLSearchParams(search)}`

function Parcels() {
  const { history } = useRouter()
  const { show = 'all' } = useAddress()
  const list = useQuery({ queryKey: ['parcels'], queryFn: ({ signal }) => answer<{ parcels: Parcel[] }>(trials.GET('/trials/parcels', { signal })) })
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1>Paczki</h1>
      <nav className="flex gap-2 py-2">
        {Object.entries(filters).map(([id, { name }]) => (
          <Button key={id} variant="outline" aria-pressed={id === show} onClick={() => history.push(addressOf({ screen: 'parcels', show: id }))}>
            {name}
          </Button>
        ))}
        <Button variant="outline" onClick={() => history.push(addressOf({ screen: 'parcel', id: '1' }))}>
          Szczegóły
        </Button>
      </nav>
      <ul className="divide-y">
        {list.data?.parcels.filter(filters[show]?.fits ?? (() => true)).map((row) => (
          <li key={row.id} className="flex items-center gap-4 py-2">
            <span className="w-20">{row.name}</span>
            <SentButton id={row.id} row={row} />
          </li>
        ))}
      </ul>
    </main>
  )
}

const noteTexts = { title: 'Notatka do paczki', what: 'notatkę', labels: { note: 'Notatka' } }
const addressTexts = { title: 'Adres', what: 'adres', labels: { name: 'Odbiorca', city: 'Miasto' } }

// Three saves of one document on one screen.
function ParcelParts() {
  const { history } = useRouter()
  const { id = '1' } = useAddress()
  const note = useSave({ ...parcel(id), action: 'note', fields: ({ note }) => ({ note }), send: (body, header) => put(id, 'note', header, body) })
  const address = useSave({ ...parcel(id), action: 'address', fields: ({ name, city }) => ({ name, city }), send: (body, header) => put(id, 'address', header, body) })
  const noCity = address.values?.city === '' && 'Podaj miasto'
  return (
    <main className="mx-auto grid max-w-3xl gap-6 p-6">
      <Button variant="outline" onClick={() => history.push(addressOf({ screen: 'parcels' }))}>
        Lista
      </Button>
      <Card>
        <CardContent>
          <SentButton id={id} blocked={address.doc?.city === '' && 'Najpierw uzupełnij adres'} />
        </CardContent>
      </Card>
      <SaveSection form={note} texts={noteTexts}>
        {({ field }) => field('note', (control) => <Input {...control} />)}
      </SaveSection>
      <SaveSection form={address} texts={addressTexts} blocked={noCity}>
        {({ field }) => (
          <>
            {field('name', (control) => <Input {...control} />)}
            {field('city', (control) => <Input {...control} />, { error: noCity })}
          </>
        )}
      </SaveSection>
    </main>
  )
}

const screens = { refund: Refund, shipping: Shipping, product: ProductForm, parcels: Parcels, parcel: ParcelParts }
export type ScreenName = keyof typeof screens

const places = {
  'trials/parcels/sent': (id: string) => <SentButton id={id} />,
  'trials/parcels/note': (id: string) => addressOf({ screen: 'parcel', id }),
  'trials/parcels/address': (id: string) => addressOf({ screen: 'parcel', id }),
}

function Trials() {
  const { screen = 'refund' } = useAddress()
  const Screen = screens[screen as ScreenName]
  return (
    <>
      <Screen />
      <Unfinished places={places} />
    </>
  )
}

const root = createRootRoute()
const router = createRouter({ routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/e2e/trials', component: Trials })]), trailingSlash: 'preserve' })

openDrafts('')
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { networkMode: 'always' }, mutations: { networkMode: 'always' } } })}>
    <RouterProvider router={router as never} />
  </QueryClientProvider>,
)
