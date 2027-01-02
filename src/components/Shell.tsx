import type { MouseEvent } from 'react'
import { Link, Outlet } from '@tanstack/react-router'
import { useLanguage, useTexts } from '@/integrations/language'
import { useMenu } from '@/integrations/useMenu'
import { LanguageSelect } from './LanguageSelect'
import { texts } from './Shell.texts'

const place = 'flex min-h-11 items-center rounded-lg px-3 whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground'

function takeFocusAlsoInSafari(event: MouseEvent<HTMLElement>) {
  const isFromKeyboard = event.detail === 0
  const ring = { preventScroll: true, focusVisible: isFromKeyboard }
  event.currentTarget.focus(ring)
}

function startListFromTop(event: MouseEvent<HTMLElement>) {
  const isForNewTab = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
  if (!isForNewTab) document.querySelector('[data-scroll-restoration-id]')?.scrollTo({ top: 0 })
}

export function Shell() {
  const t = useTexts(texts)
  const language = useLanguage()
  const menu = useMenu()
  return (
    <>
      <header className="sticky top-0 z-20 h-(--header) overflow-x-auto border-b bg-background">
        <div className="mx-auto flex h-full max-w-5xl items-center gap-2 px-3">
          <nav aria-label={t.menu} className="flex items-center gap-2">
            {menu.map(({ to, name, isHere, isLoadedEarly }) => (
              <Link
                key={to}
                to={to}
                {...(isHere && { search: true })}
                preload={isLoadedEarly ? 'render' : 'intent'}
                onClick={(event) => {
                  takeFocusAlsoInSafari(event)
                  if (isHere) startListFromTop(event)
                }}
                className={place}
              >
                {name[language]}
              </Link>
            ))}
          </nav>
          <LanguageSelect />
        </div>
      </header>
      <Outlet />
    </>
  )
}
