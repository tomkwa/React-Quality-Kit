import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, useRouter, type LinkProps } from '@tanstack/react-router'
import { useEscape } from '@/integrations/useEscape'

export function BackToList({ to, children }: { to: NonNullable<LinkProps['to']>; children: ReactNode }) {
  const router = useRouter()
  const [here] = useState(() => router.latestLocation)
  const isListBefore = here.state.listBefore === to
  const link = useRef<HTMLAnchorElement>(null)
  useEscape(() => link.current?.click())
  const goBack = (event: MouseEvent) => {
    if (!isListBefore || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    const isLeaving = router.latestLocation.href !== here.href
    if (!isLeaving) router.history.back()
  }
  return (
    <Link
      ref={link}
      to={to}
      preload={isListBefore ? false : 'intent'}
      onClick={goBack}
      className="flex min-h-11 items-center justify-self-start underline underline-offset-4"
    >
      {children}
    </Link>
  )
}
