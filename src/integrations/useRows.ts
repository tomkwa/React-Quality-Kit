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
  const isEndNear = canLoadMore && (visible.at(-1)?.index ?? 0) >= count - rowsAhead
  const load = useEffectEvent(loadMore)
  useEffect(() => {
    if (isEndNear) load()
  }, [isEndNear])
  useRowKeys(frame)
  return { setFrame, visible, height: virtualizer.getTotalSize() }
}

const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 }

function rowAfter(frame: HTMLElement, step: number) {
  const links = [...frame.querySelectorAll('a')]
  const current = links.findIndex((link) => link === document.activeElement)
  if (current >= 0) return links[current + step]
  const { top } = frame.getBoundingClientRect()
  return step > 0 ? links.find((link) => link.getBoundingClientRect().top >= top) : undefined
}

function useRowKeys(frame: HTMLElement | null) {
  useEffect(() => {
    if (!frame) return
    const move = (event: KeyboardEvent) => {
      const step = steps[event.key]
      if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.target instanceof HTMLSelectElement || document.querySelector('[role=dialog]')) return
      const row = rowAfter(frame, step)
      if (!row) return
      event.preventDefault()
      row.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'nearest' })
    }
    window.addEventListener('keydown', move)
    return () => window.removeEventListener('keydown', move)
  }, [frame])
}

export function focusWhenFree(row: HTMLElement | null) {
  if (document.activeElement === document.body) row?.focus({ preventScroll: true })
}
