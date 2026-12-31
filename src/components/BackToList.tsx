import { useRef, type MouseEvent } from 'react'
import { Link, useLocation, useRouter } from '@tanstack/react-router'
import { useEscape } from '@/integrations/useEscape'

export function BackToList() {
  const router = useRouter()
  const listBefore = useLocation({ select: ({ state }) => state.listFilter })
  const link = useRef<HTMLAnchorElement>(null)
  useEscape(() => link.current?.click())
  const goBack = (event: MouseEvent) => {
    if (!listBefore || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    router.history.back()
  }
  return (
    <Link ref={link} to="/orders" search={listBefore ?? {}} onClick={goBack} className="flex min-h-11 items-center justify-self-start underline underline-offset-4">
      Wróć do listy
    </Link>
  )
}
