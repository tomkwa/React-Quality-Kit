import type * as React from "react"
import { Input } from "@/components/ui/input"

function NumberInput(props: Omit<React.ComponentProps<typeof Input>, "type" | "inputMode">) {
  return <Input autoComplete="off" {...props} inputMode="decimal" />
}

export { NumberInput }
