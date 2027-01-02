import * as React from "react"
import { Input } from "@/components/ui/input"
import { dayIn, readDay } from "@/domain/day"
import { useLanguage, useTexts } from "@/integrations/language"
import { texts } from "./day-input.texts"

function DayInput({
  value,
  onValueChange,
  onBlur,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type" | "inputMode" | "value" | "defaultValue" | "onChange"> & {
  value: string
  onValueChange: (text: string) => void
}) {
  const t = useTexts(texts)
  const { typedDay } = dayIn(useLanguage())
  const [isTyping, setIsTyping] = React.useState(false)
  const day = readDay(value).value
  return (
    <Input
      autoComplete="off"
      placeholder={t.pattern}
      {...props}
      inputMode="numeric"
      value={day && !isTyping ? typedDay(day) : value}
      onChange={(event) => {
        setIsTyping(true)
        onValueChange(event.target.value)
      }}
      onBlur={(event) => {
        setIsTyping(false)
        onBlur?.(event)
      }}
    />
  )
}

export { DayInput }
