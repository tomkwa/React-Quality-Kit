import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { SaveForm } from '@/components/SaveForm'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import '@/index.css'
import { openDrafts } from '@/integrations/drafts'
import { api } from '@/queries/api'
import { useSave } from '@/queries/useSave'

// The shared form on a document with two fields. The template itself has no such screen, so tests bring their own document.
type Box = { name: string; price: string; version: string }
const boxes: any = api

const texts = { title: 'Pudełko', what: 'zmiany', labels: { name: 'Nazwa', price: 'Cena' }, refusals: { TOO_CHEAP: 'Najniższa cena to 10.' } }

function BoxForm({ id }: { id: string }) {
  const params = { path: { id } }
  const form = useSave({
    document: `boxes/${id}`,
    action: 'edit',
    load: (signal): Promise<{ data?: Box }> => boxes.GET('/boxes/{id}', { params, signal }),
    fields: ({ name, price }) => ({ name, price }),
    send: (body, header) => boxes.PUT('/boxes/{id}', { params: { ...params, header }, body }),
  })
  return (
    <SaveForm form={form} texts={texts}>
      {({ field }) => (
        <>
          {field('name', (control) => <Input {...control} />)}
          {field('price', (control) => <Input {...control} />)}
        </>
      )}
    </SaveForm>
  )
}

function Boxes() {
  const [id, setId] = useState('1')
  return (
    <>
      <Button className="fixed top-0 right-0 z-20" variant="outline" onClick={() => setId(id === '1' ? '2' : '1')}>
        Drugie pudełko
      </Button>
      <BoxForm id={id} />
    </>
  )
}

openDrafts('')
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { networkMode: 'always' }, mutations: { networkMode: 'always' } } })}>
    <Boxes />
  </QueryClientProvider>,
)
