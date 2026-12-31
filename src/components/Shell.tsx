import { Link, Outlet, useSearch } from '@tanstack/react-router'

const place = 'flex min-h-11 items-center rounded-lg px-3 text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground'

export function Shell() {
  const orderFilter = useSearch({ from: '/orders/', shouldThrow: false })
  return (
    <>
      <header className="sticky top-0 z-10 h-(--header) border-b bg-background">
        <nav aria-label="Menu" className="mx-auto flex h-full max-w-5xl items-center gap-2 px-3">
          <Link to="/orders" search={orderFilter ?? {}} preload="render" className={place}>
            Zamówienia
          </Link>
          <Link to="/" className={place}>
            Nowe zamówienie
          </Link>
        </nav>
      </header>
      <Outlet />
    </>
  )
}
