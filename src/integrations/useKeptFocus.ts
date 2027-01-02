import { useEffect, useState } from 'react'

export function useKeptFocus() {
  const [place, setPlace] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!place) return
    let last: EventTarget | null = null
    const remember = (event: FocusEvent) => {
      last = event.target
    }
    const forget = ({ target }: FocusEvent) => {
      queueMicrotask(() => {
        const isLeft = target instanceof Node && target.isConnected && document.activeElement !== target
        if (isLeft && last === target) last = null
      })
    }
    const removal = new MutationObserver(() => {
      const isGone = last instanceof Node && !last.isConnected
      if (isGone && document.activeElement === document.body) place.focus({ preventScroll: true })
    })
    place.addEventListener('focusin', remember)
    place.addEventListener('focusout', forget)
    removal.observe(place, { childList: true, subtree: true })
    return () => {
      place.removeEventListener('focusin', remember)
      place.removeEventListener('focusout', forget)
      removal.disconnect()
    }
  }, [place])
  return setPlace
}
