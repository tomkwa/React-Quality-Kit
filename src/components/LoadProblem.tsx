import { Button } from '@/components/ui/button'
import { useTexts } from '@/integrations/language'
import { texts } from './LoadProblem.texts'

type Props = { text: string; query: { isFetching: boolean; refetch: () => Promise<unknown> } }

export function LoadProblem({ text, query }: Props) {
  const t = useTexts(texts)
  const retry = () => {
    query.refetch().catch(reportError)
  }
  return (
    <div role="alert" data-tone="not-read" className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-destructive/40 px-4 py-3">
      {text}
      <Button type="button" variant="outline" size="lg" disabled={query.isFetching} onClick={retry}>
        {t.loadAgain}
      </Button>
    </div>
  )
}
