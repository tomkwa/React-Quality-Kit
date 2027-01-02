import { Field as FieldPrimitive } from "@base-ui/react/field"
import { Radio as RadioPrimitive } from "@base-ui/react/radio"
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group"
import { cn } from "cn"

function RadioGroup<Value extends string>({ className, ...props }: RadioGroupPrimitive.Props<Value>) {
  return <RadioGroupPrimitive data-slot="radio-group" className={cn("grid gap-2", className)} {...props} />
}

function Radio({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <FieldPrimitive.Item render={<span className="contents" />}>
      <RadioPrimitive.Root
        data-slot="radio"
        nativeButton
        render={<button type="button" />}
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-full border border-muted-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive data-checked:border-primary data-checked:bg-primary disabled:opacity-50",
          className
        )}
        {...props}
      >
        <RadioPrimitive.Indicator className="size-2 rounded-full bg-primary-foreground" />
      </RadioPrimitive.Root>
    </FieldPrimitive.Item>
  )
}

export { Radio, RadioGroup }
