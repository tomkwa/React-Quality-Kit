import { useEffect, useEffectEvent, useState } from 'react'
import { useElementScrollRestoration } from '@tanstack/react-router'
import { useVirtualizer } from '@tanstack/react-virtual'

const rowsAhead = 25

type Rows = { id: string; count: number; rowHeightRem: number; canLoadMore: boolean; loadMore: () => void }

const textSize = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize)

export function useRows({ id, count, rowHeightRem, canLoadMore, loadMore }: Rows) {
  const [frame, setFrame] = useState<HTMLElement | null>(null)
  const [rowHeight, setRowHeight] = useState(() => rowHeightRem * textSize())
  const [isScrolled, setIsScrolled] = useState(false)
  const left = useElementScrollRestoration({ id })
  const virtualizer = useVirtualizer({
    count,
    estimateSize: () => rowHeight,
    getScrollElement: () => frame,
    initialOffset: left?.scrollY ?? 0,
    overscan: 12,
  })
  const visible = virtualizer.getVirtualItems()
  const { startIndex, endIndex } = virtualizer.range ?? { startIndex: 0, endIndex: 0 }
  const isEndNear = canLoadMore && endIndex >= count - rowsAhead
  const load = useEffectEvent(loadMore)
  useEffect(() => {
    if (isEndNear) load()
  }, [isEndNear])
  useFocusBack(frame, visible.length > 0)
  useRowKeys(frame)
  useRoomForEdges(frame, (isHigher) => {
    setRowHeight(rowHeightRem * textSize())
    setIsScrolled(isHigher)
  })
  useEffect(() => virtualizer.measure(), [virtualizer, rowHeight])
  return { setFrame, visible, firstInView: startIndex, height: virtualizer.getTotalSize(), isScrolled }
}

function useFocusBack(frame: HTMLElement | null, isDrawn: boolean) {
  useEffect(() => {
    if (isDrawn && document.activeElement === document.body) frame?.querySelector<HTMLElement>('[data-last-opened] a')?.focus({ preventScroll: true })
  }, [frame, isDrawn])
}

function useRoomForEdges(frame: HTMLElement | null, onResize: (isHigher: boolean) => void) {
  const resized = useEffectEvent(onResize)
  useEffect(() => {
    const table = frame?.querySelector('table')
    if (!frame || !table) return
    const heightOf = (edge: string) => table.querySelector(edge)?.getBoundingClientRect().height ?? 0
    const resize = new ResizeObserver(() => {
      frame.style.setProperty('scroll-padding-block', `${heightOf('thead')}px ${heightOf('tfoot')}px`)
      resized(frame.scrollHeight > frame.clientHeight)
    })
    resize.observe(table)
    resize.observe(frame)
    return () => resize.disconnect()
  }, [frame])
}

const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 }

const lineOf = (handle: Element) => handle.closest('tr') ?? handle
const handleIn = (row: Element) => row.querySelector<HTMLElement>('a, button:enabled:not([role])') ?? []

function rowAfter(frame: HTMLElement, step: number) {
  const handles = [...frame.querySelectorAll('tbody tr')].flatMap(handleIn)
  const current = handles.findIndex((handle) => lineOf(handle).contains(document.activeElement))
  if (current >= 0) return handles[current + step]
  const headerEnd = frame.querySelector('thead')?.getBoundingClientRect().bottom ?? frame.getBoundingClientRect().top
  return step > 0 ? handles.find((handle) => lineOf(handle).getBoundingClientRect().top >= headerEnd) : undefined
}

function isMovable(frame: HTMLElement, target: EventTarget | null) {
  if (target === document.body) return true
  if (!(target instanceof Element)) return false
  return frame.contains(target) ? !target.matches('input, select, textarea') : target.matches('input[type=search], a[aria-current=page]')
}

function useRowKeys(frame: HTMLElement | null) {
  useEffect(() => {
    if (!frame) return
    const move = (event: KeyboardEvent) => {
      const step = steps[event.key]
      if (!step || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const row = isMovable(frame, event.target) ? rowAfter(frame, step) : undefined
      if (!row) return
      event.preventDefault()
      row.focus({ preventScroll: true })
      lineOf(row).scrollIntoView({ block: 'nearest' })
    }
    window.addEventListener('keydown', move)
    return () => window.removeEventListener('keydown', move)
  }, [frame])
}
