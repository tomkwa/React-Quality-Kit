import { useEffect, useEffectEvent } from 'react'

export function useEscape(onEscape: () => void) {
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.repeat && !event.isComposing && !event.defaultPrevented) onEscape()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => escape(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
}
