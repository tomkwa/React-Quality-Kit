import { useLocation, useRouter, type StaticDataRouteOption } from '@tanstack/react-router'
import type { Language } from '@/domain/language'

type MenuEntry = { place: number; name: Record<Language, string>; isLoadedEarly?: boolean }
type Pages = Record<string, { options: { staticData?: StaticDataRouteOption } }>

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    menu?: MenuEntry
  }
}

export function useMenu() {
  const pages: Pages = { ...useRouter().routesByPath }
  const here = useLocation({ select: ({ pathname }) => pathname })
  return Object.entries(pages)
    .flatMap(([to, { options }]) => (options.staticData?.menu ? [{ to, isHere: to === here, ...options.staticData.menu }] : []))
    .sort((one, other) => one.place - other.place)
}
