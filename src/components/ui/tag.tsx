import * as React from "react"

const tones = {
  good: "bg-good-soft text-good",
  warn: "bg-warn-soft text-warn",
  destructive: "bg-destructive-soft text-destructive",
  info: "bg-info-soft text-info",
  neutral: "bg-neutral-soft text-neutral",
}

type TagTone = keyof typeof tones

function Tag({ tone, children }: { tone: TagTone; children: React.ReactNode }) {
  return <span className={`inline-flex max-w-full rounded-md px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>
}

export { Tag, type TagTone }
