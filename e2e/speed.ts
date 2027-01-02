import type { Page } from '@playwright/test'
import { expect } from './test.ts'

// React tells its developer tools about every commit, also in a built application. Call this before the page opens.
export async function watchRenders(page: Page) {
  await page.addInitScript(() => {
    const performedWork = 1
    const drawn: Element[] = []
    const placeOf = (fiber: any): Element | null => {
      if (fiber.stateNode instanceof Element) return fiber.stateNode
      let place = null
      for (let child = fiber.child; child && !place; child = child.sibling) place = placeOf(child)
      return place
    }
    const walk = (fiber: any) => {
      const isComponent = typeof fiber.type === 'function' || (typeof fiber.type === 'object' && fiber.type !== null)
      const place = isComponent && fiber.flags & performedWork && placeOf(fiber)
      if (place) drawn.push(place)
      if (fiber.alternate && fiber.child === fiber.alternate.child) return
      for (let child = fiber.child; child; child = child.sibling) walk(child)
    }
    const nothing = () => {}
    const onCommitFiberRoot = (_: number, root: any) => walk(root.current)
    Object.assign(window, { drawn, __REACT_DEVTOOLS_GLOBAL_HOOK__: { renderers: new Map(), supportsFiber: true, inject: () => 1, onScheduleFiberRoot: nothing, onCommitFiberUnmount: nothing, onPostCommitFiberRoot: nothing, onCommitFiberRoot } })
  })
}

const settle = (page: Page) =>
  page.evaluate(async () => {
    for (let frame = 0; frame < 2; frame += 1) await new Promise(requestAnimationFrame)
    await new Promise((done) => setTimeout(done, 50))
  })

// How many components one action draws inside one part of the screen, and how many outside it. None at all means that the watching broke, for example after an update of React.
export async function rendersOf(page: Page, part: string, act: () => Promise<unknown>) {
  await settle(page)
  await page.evaluate(() => (window as any).drawn.splice(0))
  await act()
  await settle(page)
  const all: boolean[] = await page.evaluate((within) => (window as any).drawn.map((place: Element) => place.closest(within) !== null), part)
  expect(all.length, 'licznik widzi rysowanie').toBeGreaterThan(0)
  const inside = all.filter(Boolean).length
  return { inside, outside: all.length - inside }
}
