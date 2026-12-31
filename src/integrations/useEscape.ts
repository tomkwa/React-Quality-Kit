import { useEffect, useEffectEvent } from 'react'

export function useEscape(onEscape: () => void) {
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.isComposing && !document.querySelector('[role=dialog]')) onEscape()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => escape(event)
    window.addEventListener('keydown', listen, { capture: true })
    return () => window.removeEventListener('keydown', listen, { capture: true })
  }, [])
}
