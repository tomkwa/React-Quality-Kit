import { EmptyState } from '@/components/EmptyState'
import { LoadProblem } from '@/components/LoadProblem'
import { Notice } from '@/components/Notice'
import { Table, type Columns } from '@/components/ui/table'
import { momentIn } from '@/domain/moment'
import { useLanguage, useTexts } from '@/integrations/language'
import { useOrderHistory, type Change } from '@/queries/orders'
import { texts } from './HistoryTab.texts'

export function HistoryTab({ orderId }: { orderId: string }) {
  const t = useTexts(texts)
  const history = useOrderHistory(orderId)
  const columns = useColumns()
  return (
    <div className="grid gap-4">
      {history.isPending && <Notice tone="wait">{t.loading}</Notice>}
      {history.isError && <LoadProblem text={history.data ? t.notRefreshed : t.notLoaded} query={history} />}
      {history.data?.length === 0 && (
        <EmptyState kind="nothingYet" title={t.nothingYet}>
          {t.willBeHere}
        </EmptyState>
      )}
      {history.data && history.data.length > 0 && <Table label={t.title} columns={columns} rows={history.data} keyOf={(change) => change.changeId} />}
    </div>
  )
}

function useColumns(): Columns<Change> {
  const t = useTexts(texts)
  const moment = momentIn(useLanguage())
  return [
    { kind: 'name', header: t.change, width: 'rest', cell: ({ kind, text }) => (text ? t.kinds[kind] : t.noteRemoved), second: ({ text }) => text },
    { kind: 'text', header: t.when, width: 11, cell: ({ at }) => moment(at) },
  ]
}
