import { useTexts } from '@/integrations/language'
import { texts } from './problems.texts'

type Problem = keyof (typeof texts)['pl'] | 'empty'

export function useProblem<Own extends string = never>(own?: Record<Own, string>) {
  const sentences: Partial<Record<string, string>> = { ...useTexts(texts), ...own }
  return (problem: Problem | Own | null) => (problem === null ? undefined : sentences[problem])
}
