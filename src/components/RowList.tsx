import type { ReactNode } from 'react'
import { useCameFrom } from '@/integrations/useCameFrom'
import { useRows } from '@/integrations/useRows'

type Props<Row> = {
  label: string
  rows: Row[]
  pathOf: (row: Row) => string
  query: { isPlaceholderData: boolean; hasNextPage: boolean; isFetching: boolean; isFetchNextPageError: boolean; fetchNextPage: () => Promise<unknown> }
  children: (row: Row, link: { tabIndex: number }) => ReactNode
}

export function RowList<Row>({ label, rows, pathOf, query, children }: Props<Row>) {
  const cameFrom = useCameFrom()
  const { setFrame, visible, firstInView, height } = useRows({
    id: 'rows',
    count: rows.length,
    rowHeight: 56,
    canLoadMore: query.hasNextPage && !query.isFetching && !query.isFetchNextPageError,
    loadMore: () => {
      query.fetchNextPage().catch(reportError)
    },
  })
  return (
    <div ref={setFrame} data-scroll-restoration-id="rows" aria-busy={query.isPlaceholderData} className="min-h-0 flex-1 overflow-y-auto border-t aria-busy:opacity-60">
      <ul aria-label={label} className="relative" style={{ height }}>
        {visible.map(({ index, start }) => {
          const row = rows[index]
          return (
            row && (
              <li
                key={pathOf(row)}
                aria-posinset={index + 1}
                aria-setsize={query.hasNextPage ? -1 : rows.length}
                data-last-opened={cameFrom === pathOf(row) || undefined}
                className="absolute inset-x-0 top-0 h-14 border-b"
                style={{ transform: `translateY(${start}px)` }}
              >
                {children(row, { tabIndex: index < firstInView ? -1 : 0 })}
              </li>
            )
          )
        })}
      </ul>
    </div>
  )
}
