import { useRef, type MouseEvent } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import { useCameFrom } from '@/integrations/useCameFrom'
import { useEscape } from '@/integrations/useEscape'

export function BackToList() {
  const router = useRouter()
  const cameFrom = useCameFrom()
  const link = useRef<HTMLAnchorElement>(null)
  useEscape(() => link.current?.click())
  const goBack = (event: MouseEvent) => {
    if (cameFrom !== '/orders' || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    router.history.back()
  }
  return (
    <Link ref={link} to="/orders" onClick={goBack} className="flex min-h-11 items-center justify-self-start underline underline-offset-4">
      Wróć do listy
    </Link>
  )
}
