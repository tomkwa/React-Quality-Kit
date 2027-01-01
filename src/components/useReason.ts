import { useTexts } from '@/integrations/language'
import { texts } from './refusals.texts'

type Reasons = Record<number, string>

export function useReason(own: Reasons) {
  const aboutThePerson: Reasons = useTexts(texts)
  return ({ status }: { status: number }) => own[status] ?? aboutThePerson[status]
}
