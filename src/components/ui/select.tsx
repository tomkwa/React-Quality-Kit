import type * as React from "react"
import { cn } from "cn"

function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select data-slot="select" className={cn("h-8 rounded-lg border border-input bg-background px-2.5 text-sm", className)} {...props} />
}

export { Select }
