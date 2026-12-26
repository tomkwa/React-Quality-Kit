import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { SaveForm } from '@/components/SaveForm'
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

const screens: Record<string, () => React.ReactNode> = { refund: Refund, shipping: Shipping, product: ProductForm }
const Screen = screens[new URLSearchParams(location.search).get('screen') ?? ''] ?? Refund

openDrafts('')
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { networkMode: 'always' }, mutations: { networkMode: 'always' } } })}>
    <Screen />
  </QueryClientProvider>,
)
