import * as React from "react"
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { Link, type LinkProps } from "@tanstack/react-router"

const Shown = React.createContext("")

function Tabs({ shown, children }: { shown: string; children: React.ReactNode }) {
  return (
    <Shown value={shown}>
      <TabsPrimitive.Root value={shown} className="grid gap-6">{children}</TabsPrimitive.Root>
    </Shown>
  )
}

function TabList({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <TabsPrimitive.List aria-label={label} className="flex gap-1 overflow-x-auto border-b">
      {children}
    </TabsPrimitive.List>
  )
}

function Tab({ value, link, children }: { value: string; link: LinkProps; children: React.ReactNode }) {
  return (
    <TabsPrimitive.Tab
      value={value}
      nativeButton={false}
      render={<Link {...link} replace state resetScroll={false} ignoreBlocker />}
      className="flex min-h-11 items-center border-b-2 border-transparent px-3 whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:inset-ring-2 focus-visible:inset-ring-ring data-active:border-foreground data-active:font-medium data-active:text-foreground"
    >
      {children}
    </TabsPrimitive.Tab>
  )
}

function TabPanel({ value, children }: { value: string; children: React.ReactNode }) {
  const isShown = React.useContext(Shown) === value
  const [wasShown, setWasShown] = React.useState(isShown)
  if (isShown && !wasShown) setWasShown(true)
  return (
    <TabsPrimitive.Panel value={value} keepMounted className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {wasShown && children}
    </TabsPrimitive.Panel>
  )
}

export { Tabs, TabList, Tab, TabPanel }
