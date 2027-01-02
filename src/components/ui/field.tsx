import type * as React from "react"
import { Field as FieldPrimitive } from "@base-ui/react/field"
import { cn } from "cn"
import { Label } from "@/components/ui/label"

const unitRoom = (unit: string): React.CSSProperties & Record<"--unit", string> => ({ "--unit": `${unit.length}ch` })

function Field({
  label,
  unit,
  hint,
  error,
  className,
  children,
}: {
  label: string | null
  unit?: string
  hint?: string | undefined
  error?: string | null | undefined
  className?: string
  children: React.ReactNode
}) {
  return (
    <FieldPrimitive.Root data-slot="field" invalid={Boolean(error)} className={cn("grid content-start gap-2", className)}>
      {label !== null && (
        <FieldPrimitive.Label render={<Label />}>
          <span>
            {label}
            {unit && <span className="sr-only">{` (${unit})`}</span>}
          </span>
        </FieldPrimitive.Label>
      )}
      <div className={cn("relative grid min-w-0", unit && "[&_input]:pr-[calc(var(--unit)+1.25rem)]")} style={unit ? unitRoom(unit) : undefined}>
        {children}
        {unit && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-muted-foreground">
            {unit}
          </span>
        )}
      </div>
      {error ? (
        <FieldPrimitive.Error match className="text-sm text-destructive">
          {error}
        </FieldPrimitive.Error>
      ) : (
        hint && <FieldPrimitive.Description className="text-sm text-muted-foreground">{hint}</FieldPrimitive.Description>
      )}
    </FieldPrimitive.Root>
  )
}

export { Field }
