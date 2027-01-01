import { useEffect, useEffectEvent } from 'react'

const isOnDisabledButton = ({ target }: KeyboardEvent) => target instanceof Element && target.matches('[aria-disabled=true]:not([role=dialog] *)')

export function useEscape(onEscape: () => void) {
  const escape = useEffectEvent((event: KeyboardEvent) => {
    const isTaken = event.defaultPrevented && !isOnDisabledButton(event)
    if (event.key === 'Escape' && !event.repeat && !event.isComposing && !isTaken) onEscape()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => escape(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
}
