import { useEffect, useEffectEvent, useState } from 'react'
import { useElementScrollRestoration } from '@tanstack/react-router'
import { useVirtualizer } from '@tanstack/react-virtual'

const rowsAhead = 25

type Rows = { id: string; count: number; rowHeight: number; canLoadMore: boolean; loadMore: () => void }

export function useRows({ id, count, rowHeight, canLoadMore, loadMore }: Rows) {
  const [frame, setFrame] = useState<HTMLElement | null>(null)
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
  return { setFrame, visible, firstInView: startIndex, height: virtualizer.getTotalSize() }
}

function useFocusBack(frame: HTMLElement | null, isDrawn: boolean) {
  useEffect(() => {
    if (isDrawn && document.activeElement === document.body) frame?.querySelector<HTMLElement>('[data-last-opened] a')?.focus({ preventScroll: true })
  }, [frame, isDrawn])
}

const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 }

function rowAfter(frame: HTMLElement, step: number) {
  const links = [...frame.querySelectorAll('a')]
  const current = links.findIndex((link) => link === document.activeElement)
  if (current >= 0) return links[current + step]
  const { top } = frame.getBoundingClientRect()
  return step > 0 ? links.find((link) => link.getBoundingClientRect().top >= top) : undefined
}

const isMovable = (frame: HTMLElement, target: EventTarget | null) =>
  target === document.body || (target instanceof Element && (frame.contains(target) || target.matches('input[type=search], a[aria-current=page]')))

function useRowKeys(frame: HTMLElement | null) {
  useEffect(() => {
    if (!frame) return
    const move = (event: KeyboardEvent) => {
      const step = steps[event.key]
      if (!step || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const row = isMovable(frame, event.target) ? rowAfter(frame, step) : undefined
      if (!row) return
      event.preventDefault()
      row.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'nearest' })
    }
    window.addEventListener('keydown', move)
    return () => window.removeEventListener('keydown', move)
  }, [frame])
}
