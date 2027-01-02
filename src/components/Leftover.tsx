import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'

export function Leftover({ label, text }: { label: string; text: string | undefined }) {
  return text && (
    <Field label={label}>
      <Textarea readOnly value={text} />
    </Field>
  )
}
