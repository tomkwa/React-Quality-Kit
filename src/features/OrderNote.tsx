import { SaveForm } from '@/components/SaveForm'
import { Textarea } from '@/components/ui/textarea'
import { invoiceText } from '@/domain/invoice'
import { useOrderNote } from '@/queries/orders'

const texts = { title: 'Zamówienie', what: 'notatkę', labels: { note: 'Notatka' } }
const limit = 500

export function OrderNote({ orderId }: { orderId: string }) {
  const form = useOrderNote(orderId)
  const { length } = [...(form.values?.note ?? '')]
  const tooLong = length > limit && `Skróć notatkę o ${length - limit} zn.`
  return (
    <SaveForm form={form} texts={texts} blocked={tooLong}>
      {({ doc, field }) => (
        <>
          <p>{invoiceText(doc)}</p>
          {field('note', (control) => <Textarea {...control} />, { hint: `Najwyżej ${limit} znaków.`, error: tooLong })}
        </>
      )}
    </SaveForm>
  )
}
