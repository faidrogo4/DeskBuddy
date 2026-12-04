import baseCss from '@/assets/styles/index.css?raw'
import { getAnimatedTheme } from 'common/animatedThemes'
import { getThemeSheet } from '@/util/themeSheets'

/**
 * Colors for the theme picker, read from the same stylesheets the editor
 * applies, so the swatches and hover preview can't drift from the real theme.
 * Every theme is layered over the `:root` defaults in styles/index.css.
 */

interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

export type SwatchRole =
  | 'scene'
  | 'background'
  | 'sidebar'
  | 'text'
  | 'heading'
  | 'accent'
  | 'link'
  | 'code'

export interface ThemeSwatch {
  role: SwatchRole
  /** Opaque hex, as the color appears over the editor background. */
  color: string
  /** CSS background for the dot; an animated theme's scene shows its gradient. */
  fill: string
}

/** Resolved colors for the editor mock in the hover preview (all opaque hex). */
export interface ThemePreviewColors {
  background: string
  sidebar: string
  text: string
  muted: string
  heading: string
  accent: string
  onAccent: string
  link: string
  codeBackground: string
  code: string
  highlight: string
  border: string
  /** Animated themes: the scene's dominant tone and its reading-surface opacity. */
  scene?: string
  surfaceAlpha?: number
}

const MAX_SWATCHES = 6
/** Swatches closer than this (summed RGB channel distance) read as one color. */
const MIN_SWATCH_DISTANCE = 24

const stripComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Custom properties declared in the stylesheet's top-level `:root` blocks; later ones win. */
export const readRootVariables = (css: string): Map<string, string> => {
  const vars = new Map<string, string>()
  const blocks = /(?:^|[}\s]):root\s*\{([^}]*)\}/g
  for (const [, body] of stripComments(css).matchAll(blocks)) {
    for (const [, name, value] of body.matchAll(/--([\w-]+)\s*:\s*([^;]+)/g)) {
      vars.set(name, value.trim())
    }
  }
  return vars
}

/** Replace `var(--x)` references until only literal values remain. */
const resolveValue = (vars: ReadonlyMap<string, string>, value: string, depth = 0): string => {
  if (depth > 8) return value
  const next = value.replace(
    /var\(\s*--([\w-]+)\s*(?:,\s*([^()]*))?\)/g,
    (_, name: string, fallback?: string) => {
      return vars.get(name) ?? fallback?.trim() ?? ''
    }
  )
  return next === value ? value : resolveValue(vars, next, depth + 1)
}

const NAMED: Readonly<Record<string, Rgba>> = {
  transparent: { r: 0, g: 0, b: 0, a: 0 },
  white: { r: 255, g: 255, b: 255, a: 1 },
  black: { r: 0, g: 0, b: 0, a: 1 }
}

export const parseColor = (value: string): Rgba | undefined => {
  const text = value.trim().toLowerCase()
  if (NAMED[text]) return NAMED[text]
  const hex = /^#([0-9a-f]{3,8})$/.exec(text)?.[1]
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const digits = hex.length <= 4 ? hex.split('').map((d) => d + d) : (hex.match(/../g) ?? [])
    const [r, g, b, a = 'ff'] = digits
    return { r: parseInt(r, 16), g: parseInt(g, 16), b: parseInt(b, 16), a: parseInt(a, 16) / 255 }
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(text)?.[1]
  if (fn) {
    const parts = fn.split(/[\s,/]+/).filter(Boolean)
    if (parts.length < 3) return undefined
    const channel = (part: string): number =>
      part.endsWith('%') ? (parseFloat(part) / 100) * 255 : parseFloat(part)
    const alpha =
      parts[3] === undefined
        ? 1
        : parts[3].endsWith('%')
          ? parseFloat(parts[3]) / 100
          : parseFloat(parts[3])
    const [r, g, b] = parts.slice(0, 3).map(channel)
    if ([r, g, b, alpha].some((n) => Number.isNaN(n))) return undefined
    return { r, g, b, a: alpha }
  }
  return undefined
}

const over = (top: Rgba, under: Rgba): Rgba => ({
  r: top.r * top.a + under.r * (1 - top.a),
  g: top.g * top.a + under.g * (1 - top.a),
  b: top.b * top.a + under.b * (1 - top.a),
  a: 1
})

const toHex = ({ r, g, b }: Rgba): string =>
  '#' +
  [r, g, b]
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')

const distance = (a: string, b: string): number => {
  const [x, y] = [parseColor(a), parseColor(b)]
  if (!x || !y) return Infinity
  return Math.abs(x.r - y.r) + Math.abs(x.g - y.g) + Math.abs(x.b - y.b)
}

const WHITE = NAMED.white

/** A theme's variables, resolved and flattened to opaque colors over its editor background. */
const createReader = (
  themeId: string
): ((name: string, under?: string) => string | undefined) | undefined => {
  const sheet = getThemeSheet(themeId)
  if (sheet === undefined) return undefined
  const vars = readRootVariables(baseCss)
  for (const [name, value] of readRootVariables(sheet)) vars.set(name, value)
  const color = (name: string): Rgba | undefined => {
    const raw = vars.get(name)
    return raw === undefined ? undefined : parseColor(resolveValue(vars, raw))
  }
  const background = over(color('editorBgColor') ?? WHITE, WHITE)
  return (name, under) => {
    const value = color(name)
    if (!value) return undefined
    const base = under ? (parseColor(under) ?? background) : background
    return toHex(over(value, base))
  }
}

const cache = new Map<string, { swatches: ThemeSwatch[]; preview?: ThemePreviewColors }>()

const compute = (themeId: string): { swatches: ThemeSwatch[]; preview?: ThemePreviewColors } => {
  const cached = cache.get(themeId)
  if (cached) return cached
  const read = createReader(themeId)
  if (!read) {
    const empty = { swatches: [] }
    cache.set(themeId, empty)
    return empty
  }
  const animated = getAnimatedTheme(themeId)
  const background = read('editorBgColor') ?? '#ffffff'
  const text = read('editorColor') ?? '#333333'
  const accent = read('themeColor') ?? text
  const preview: ThemePreviewColors = {
    background,
    sidebar: read('sideBarBgColor') ?? background,
    text,
    muted: read('editorColor50') ?? text,
    heading: read('h1Color') ?? read('headingColor') ?? text,
    accent,
    onAccent: read('buttonPrimaryFontColor', accent) ?? '#ffffff',
    link: read('linkColor') ?? accent,
    codeBackground: read('codeBlockBgColor') ?? background,
    code: read('codeBlockColor') ?? text,
    highlight: read('highlightColor') ?? accent,
    border: read('editorColor10') ?? text,
    ...(animated ? { scene: animated.sky, surfaceAlpha: animated.surfaceAlpha } : {})
  }

  // Most telling first; near-duplicates (a link in the accent color, a sidebar
  // matching the page) are dropped so every dot says something new.
  const plain = (role: SwatchRole, color: string): ThemeSwatch => ({ role, color, fill: color })
  const candidates: ThemeSwatch[] = [
    ...(animated ? [{ role: 'scene' as const, color: animated.sky, fill: animated.preview }] : []),
    plain('background', preview.background),
    plain('text', preview.text),
    plain('accent', preview.accent),
    plain('link', preview.link),
    plain('heading', preview.heading),
    plain('sidebar', preview.sidebar),
    plain('code', preview.codeBackground)
  ]
  const swatches: ThemeSwatch[] = []
  for (const candidate of candidates) {
    if (swatches.length >= MAX_SWATCHES) break
    if (swatches.every((kept) => distance(kept.color, candidate.color) >= MIN_SWATCH_DISTANCE)) {
      swatches.push(candidate)
    }
  }
  const result = { swatches, preview }
  cache.set(themeId, result)
  return result
}

/** Up to six distinct colors that characterize `themeId`, most telling first. */
export const getThemeSwatches = (themeId: string): ThemeSwatch[] => compute(themeId).swatches

/** The colors the hover preview paints its editor mock with, or undefined for an unknown theme. */
export const getThemePreviewColors = (themeId: string): ThemePreviewColors | undefined =>
  compute(themeId).preview
