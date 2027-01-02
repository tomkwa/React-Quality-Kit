import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

type Color = [number, number, number]

const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8')
const themes = { light: /:root \{([^}]*)\}/u, dark: /\.dark \{([^}]*)\}/u }

function colorsOf(theme: RegExp) {
  const found = [...(theme.exec(css)?.[1] ?? '').matchAll(/--([\w-]+): oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/gu)]
  return new Map(found.map(([, name = '', ...numbers]) => [name, inLight(numbers.map(Number))]))
}

function inLight([lightness = 0, chroma = 0, hue = 0]: number[]): Color {
  const [a, b] = [chroma * Math.cos((hue * Math.PI) / 180), chroma * Math.sin((hue * Math.PI) / 180)]
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  const onScreen = (value: number) => Math.min(1, Math.max(0, value))
  return [
    onScreen(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    onScreen(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    onScreen(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]
}

const brightness = ([red, green, blue]: Color) => 0.2126 * red + 0.7152 * green + 0.0722 * blue

function contrast(one: Color, other: Color) {
  const [dark = 0, light = 0] = [brightness(one), brightness(other)].sort((a, b) => a - b)
  return (light + 0.05) / (dark + 0.05)
}

for (const [name, theme] of Object.entries(themes)) {
  const colors = colorsOf(theme)
  const named = (color: string) => colors.get(color) ?? assert.fail(`${color} is missing in ${name}`)
  const isReadable = (text: string, ground: string) => {
    const found = contrast(named(text), named(ground))
    assert.ok(found >= 4.5, `${text} on ${ground} in ${name}: ${found.toFixed(2)}`)
  }

  test(`every color with a meaning can be read on the page and on its own soft background, ${name}`, () => {
    const meanings = [...colors.keys()].filter((color) => color.endsWith('-soft')).map((color) => color.slice(0, -'-soft'.length))
    assert.deepEqual(meanings.sort(), ['destructive', 'good', 'info', 'neutral', 'warn'])
    for (const meaning of meanings) for (const ground of ['background', 'popover', 'muted', `${meaning}-soft`]) isReadable(meaning, ground)
  })

  test(`quiet text can be read on the page, on a dialog and on a row under the pointer, ${name}`, () => {
    for (const ground of ['background', 'popover', 'muted']) isReadable('muted-foreground', ground)
  })
}
