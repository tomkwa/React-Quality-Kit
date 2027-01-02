import * as React from "react"
import { Link, useRouter, type LinkProps } from "@tanstack/react-router"
import { useCameFrom } from "@/integrations/useCameFrom"
import { useRows } from "@/integrations/useRows"

declare module "react" {
  interface CSSProperties {
    "--wide"?: string
    "--narrow"?: string
  }
}

type Cells<Row> = {
  header: string
  width: number | "rest"
  cell: (row: Row) => React.ReactNode
  total?: React.ReactNode
}
type NameColumn<Row> = Cells<Row> & { kind: "name"; second?: (row: Row) => React.ReactNode }
type Column<Row> = Cells<Row> & { kind: "text" | "number"; whenNarrow?: "underName" }
type Columns<Row> = [NameColumn<Row>, ...Column<Row>[]]

type Props<Row> = {
  id?: string
  label: string
  columns: Columns<Row>
  rows: Row[]
  keyOf: (row: Row) => string
  linkTo?: (row: Row) => LinkProps
  more?: {
    isPlaceholderData: boolean
    hasNextPage: boolean
    isFetching: boolean
    isFetchNextPageError: boolean
    fetchNextPage: () => Promise<unknown>
  }
}

const rowHeightRem = 3.5
const line = "grid grid-cols-(--narrow) items-center gap-x-4 px-3 @4xl:grid-cols-(--wide)"
const looks = { text: "truncate", number: "truncate text-right tabular-nums" }
const rowName =
  "block min-h-11 truncate font-medium outline-none after:absolute after:inset-0 focus-visible:after:inset-ring-2 focus-visible:after:inset-ring-ring"

const isUnderName = <Row,>(column: Column<Row>) => column.whenNarrow === "underName"
const lookOf = <Row,>(column: Column<Row>) => `${looks[column.kind]} ${isUnderName(column) ? "@max-4xl:hidden" : ""}`
const isEmpty = (shown: React.ReactNode) => shown === "" || shown === null || shown === undefined || typeof shown === "boolean"
const track = (width: number | "rest") => (width === "rest" ? "minmax(0,1fr)" : `${width}rem`)

function tracksOf<Row>([name, ...others]: Columns<Row>) {
  const narrow = others.filter((column) => !isUnderName(column))
  return {
    "--wide": [name, ...others].map(({ width }) => track(width)).join(" "),
    "--narrow": [track("rest"), ...narrow.map(({ width }) => track(width))].join(" "),
  }
}

function Table<Row>({ id = "rows", label, columns, rows, keyOf, linkTo, more }: Props<Row>) {
  const pathOf = usePathOf()
  const cameFrom = useCameFrom()
  const { setFrame, visible, firstInView, height, isScrolled } = useRows({
    id,
    count: rows.length,
    rowHeightRem,
    canLoadMore: canLoad(more),
    loadMore: () => {
      more?.fetchNextPage().catch(reportError)
    },
  })
  const hasTotal = columns.slice(1).some(({ total }) => !isEmpty(total))
  const lastRow = more?.hasNextPage ? undefined : rows.length + (hasTotal ? 2 : 1)
  const needsOwnFocus = isScrolled && !linkTo
  return (
    <div
      ref={setFrame}
      data-scroll-restoration-id={id}
      aria-busy={more?.isPlaceholderData}
      {...(needsOwnFocus && { role: "region", "aria-label": label, tabIndex: 0 })}
      className="@container max-h-[calc(100dvh-var(--header))] min-h-0 overflow-y-auto aria-busy:opacity-60"
    >
      <table
        role="table"
        aria-label={label}
        aria-rowcount={lastRow ?? -1}
        className="block text-left text-sm"
        style={tracksOf(columns)}
      >
        <Head columns={columns} />
        <tbody role="rowgroup" className="relative block" style={{ height }}>
          {visible.map(({ index, start, size }) => {
            const row = rows[index]
            if (row === undefined) return null
            const link = linkTo?.(row)
            return (
              <tr
                key={keyOf(row)}
                role="row"
                aria-rowindex={index + 2}
                data-last-opened={(link && cameFrom === pathOf(link)) || undefined}
                className={`${line} absolute inset-x-0 top-0 border-b has-[a]:hover:bg-muted has-[a:focus]:bg-muted`}
                style={{ height: size, transform: `translateY(${start}px)` }}
              >
                <CellsOf columns={columns} row={row} link={link} tabIndex={index < firstInView ? -1 : 0} />
              </tr>
            )
          })}
        </tbody>
        {hasTotal && <Total columns={columns} rowIndex={lastRow} />}
      </table>
    </div>
  )
}

function canLoad(more: Props<never>["more"]) {
  return more !== undefined && more.hasNextPage && !more.isFetching && !more.isFetchNextPageError
}

function usePathOf() {
  const router = useRouter()
  return (link: LinkProps) => router.buildLocation(link).pathname
}

function Head<Row>({ columns: [name, ...others] }: { columns: Columns<Row> }) {
  return (
    <thead role="rowgroup" className="sticky top-0 z-10 block bg-background">
      <tr role="row" aria-rowindex={1} className={`${line} h-10 border-b text-sm text-muted-foreground`}>
        <th role="columnheader" scope="col" className="truncate font-medium">{name.header}</th>
        {others.map((column) => (
          <th key={column.header} role="columnheader" scope="col" className={`font-medium ${lookOf(column)}`}>{column.header}</th>
        ))}
      </tr>
    </thead>
  )
}

function CellsOf<Row>({ columns: [name, ...others], row, link, tabIndex }: { columns: Columns<Row>; row: Row; link: LinkProps | undefined; tabIndex: number }) {
  const second = name.second?.(row)
  const moved = others.filter((column) => isUnderName(column) && !isEmpty(column.cell(row)))
  const lines = placeOf(!isEmpty(second), moved.length > 0)
  return (
    <>
      <th role="rowheader" scope="row" className="min-w-0 font-normal">
        {link ? (
          <Link {...link} tabIndex={tabIndex} className={`${rowName} ${lines.name}`}>{name.cell(row)}</Link>
        ) : (
          <span className={`block min-h-11 truncate font-medium ${lines.name}`}>{name.cell(row)}</span>
        )}
        <div className={`-mt-5 gap-x-3 text-sm text-muted-foreground ${lines.under}`}>
          {!isEmpty(second) && <span className="truncate">{second}</span>}
          {moved.map((column) => (
            <span key={column.header} className="truncate @4xl:hidden">
              <span className="sr-only">{column.header}: </span>
              {column.cell(row)}
            </span>
          ))}
        </div>
      </th>
      {others.map((column) => (
        <td key={column.header} role="cell" className={lookOf(column)}>{column.cell(row)}</td>
      ))}
    </>
  )
}

function placeOf(hasSecond: boolean, hasMoved: boolean) {
  if (hasSecond) return { name: "content-start", under: "flex" }
  return hasMoved ? { name: "content-start @4xl:content-center", under: "flex @4xl:hidden" } : { name: "content-center", under: "hidden" }
}

function Total<Row>({ columns: [name, ...others], rowIndex }: { columns: Columns<Row>; rowIndex: number | undefined }) {
  return (
    <tfoot role="rowgroup" className="sticky bottom-0 z-10 block bg-background">
      <tr role="row" aria-rowindex={rowIndex} className={`${line} min-h-12 border-t py-2 font-semibold`}>
        <th role="rowheader" scope="row" className="font-semibold wrap-anywhere">{name.total}</th>
        {others.map((column) => (
          <td key={column.header} role="cell" className={lookOf(column)}>{column.total}</td>
        ))}
      </tr>
    </tfoot>
  )
}

export { Table, type Columns }
