import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, useRouter, type LinkProps } from '@tanstack/react-router'
import { useEscape } from '@/integrations/useEscape'

export function BackToList({ to, children }: { to: NonNullable<LinkProps['to']>; children: ReactNode }) {
  const router = useRouter()
  const [isListBefore] = useState(() => router.latestLocation.state.listBefore === to)
  const link = useRef<HTMLAnchorElement>(null)
  useEscape(() => link.current?.click())
  const goBack = (event: MouseEvent) => {
    if (!isListBefore || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    const isSecondOfDoubleClick = event.detail > 1
    if (!isSecondOfDoubleClick) router.history.back()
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
