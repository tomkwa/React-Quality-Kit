import type { MouseEvent } from 'react'
import { Link, Outlet, useSearch } from '@tanstack/react-router'

const place = 'flex min-h-11 items-center rounded-lg px-3 text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground'

function takeFocusAlsoInSafari(event: MouseEvent<HTMLElement>) {
  const isFromKeyboard = event.detail === 0
  const ring = { preventScroll: true, focusVisible: isFromKeyboard }
  event.currentTarget.focus(ring)
}

function startListFromTop(event: MouseEvent<HTMLElement>) {
  takeFocusAlsoInSafari(event)
  const isForNewTab = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
  if (!isForNewTab) document.querySelector('[data-scroll-restoration-id]')?.scrollTo({ top: 0 })
}

export function Shell() {
  const orderFilter = useSearch({ from: '/orders/', shouldThrow: false })
  return (
    <>
      <header className="sticky top-0 z-10 h-(--header) border-b bg-background">
        <nav aria-label="Menu" className="mx-auto flex h-full max-w-5xl items-center gap-2 px-3">
          <Link to="/orders" search={orderFilter ?? {}} preload="render" onClick={startListFromTop} className={place}>
            Zamówienia
          </Link>
          <Link to="/" onClick={takeFocusAlsoInSafari} className={place}>
            Nowe zamówienie
          </Link>
        </nav>
      </header>
      <Outlet />
    </>
  )
}
