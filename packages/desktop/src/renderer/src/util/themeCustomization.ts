import { getThemeBackgroundColor, isDarkThemeId } from 'common/theme'
import { getAnimatedTheme } from 'common/animatedThemes'

/** A user's overrides for one theme. Absent keys keep the theme's own value. */
export interface ThemeCustomization {
  fontId?: string
  textColor?: string
  headingColor?: string
  accentColor?: string
  highlightColor?: string
  backgroundColor?: string
}

/** Keyed by theme id, so each theme keeps its own overrides. */
export type ThemeCustomizations = Record<string, ThemeCustomization>

export type ColorSlot = Exclude<keyof ThemeCustomization, 'fontId'>

export const COLOR_SLOTS: readonly ColorSlot[] = [
  'textColor',
  'headingColor',
  'accentColor',
  'highlightColor',
  'backgroundColor'
]

export interface CuratedFont {
  id: string
  /** Display name; also the CSS family name for bundled fonts. */
  label: string
  family: string
}

// Every family except "system" ships in assets/fonts (see styles/fonts.css),
// so the list renders the same on every machine.
export const CURATED_FONTS: readonly CuratedFont[] = [
  { id: 'open-sans', label: 'Open Sans', family: '"Open Sans"' },
  { id: 'inter', label: 'Inter', family: '"Inter"' },
  { id: 'nunito', label: 'Nunito', family: '"Nunito"' },
  { id: 'atkinson-hyperlegible', label: 'Atkinson Hyperlegible', family: '"Atkinson Hyperlegible"' },
  { id: 'lora', label: 'Lora', family: '"Lora"' },
  { id: 'literata', label: 'Literata', family: '"Literata"' },
  { id: 'merriweather', label: 'Merriweather', family: '"Merriweather"' },
  { id: 'eb-garamond', label: 'EB Garamond', family: '"EB Garamond"' },
  { id: 'ibm-plex-mono', label: 'IBM Plex Mono', family: '"IBM Plex Mono"' },
  {
    id: 'system',
    label: 'System',
    family: 'system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, sans-serif'
  }
]

export const getCuratedFontFamily = (fontId: string | undefined): string | undefined =>
  CURATED_FONTS.find((font) => font.id === fontId)?.family

// Each slot offers a light-theme and a dark-theme set, chosen so the default
// picks stay legible on that kind of background.
export const SWATCHES: Record<ColorSlot, { light: readonly string[]; dark: readonly string[] }> = {
  textColor: {
    light: ['#1f2328', '#3b3632', '#2f3e4e', '#233d2e', '#3d2a3f', '#4a3a2c'],
    dark: ['#f2efe9', '#d9dee6', '#eadcc4', '#cfe1cf', '#ddd3ef', '#cfe3f2']
  },
  headingColor: {
    light: ['#151a26', '#7a2c1c', '#1f3a5f', '#2e4a2b', '#4b2a4d', '#7a4b12'],
    dark: ['#ffffff', '#ffd9c7', '#c9dbff', '#cfeccb', '#efd3f4', '#ffe2a8']
  },
  accentColor: {
    light: ['#c93e28', '#3152d4', '#9a5f00', '#2f7a3d', '#0f7584', '#7a3fa0', '#b4325e', '#8a5a3b'],
    dark: ['#ff8a70', '#8ea6ff', '#f5b544', '#7fd18b', '#5fd0d9', '#c9a2f0', '#ff8fb3', '#d9a982']
  },
  highlightColor: {
    light: ['#ffe066', '#ffb38a', '#9be8b4', '#9fd3ff', '#d7b8ff', '#ffadc6'],
    dark: ['#ffe066', '#ffb38a', '#9be8b4', '#9fd3ff', '#d7b8ff', '#ffadc6']
  },
  backgroundColor: {
    light: ['#ffffff', '#fbf7ef', '#f6f1e7', '#f1f6f1', '#f2f5fa', '#fbf2f2'],
    dark: ['#1e1f22', '#231c18', '#161b28', '#18211c', '#211a24', '#1c2229']
  }
}

const HEX = /^#[0-9a-f]{6}$/i

export const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX.test(value)

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

const rgba = (hex: string, alpha: number): string => `rgba(${rgb(hex).join(', ')}, ${alpha})`

const luminance = (hex: string): number =>
  rgb(hex)
    .map((v) => {
      const c = v / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)

/** WCAG contrast ratio between two opaque hex colors (1–21). */
export const contrastRatio = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Body text needs 4.5:1 to meet WCAG AA. */
export const MIN_TEXT_CONTRAST = 4.5

/** Black or white, whichever reads better on `hex`. */
export const readableOn = (hex: string): string =>
  contrastRatio('#ffffff', hex) >= contrastRatio('#16181d', hex) ? '#ffffff' : '#16181d'

export const isDarkTheme = (theme: string): boolean =>
  isDarkThemeId(theme) || getAnimatedTheme(theme)?.dark === true

/** The color text actually sits on: the override, an animated theme's reading surface, or the theme's editor background. */
export const getReadingBackground = (theme: string, custom: ThemeCustomization = {}): string => {
  if (isHexColor(custom.backgroundColor)) return custom.backgroundColor
  return getAnimatedTheme(theme)?.surface ?? getThemeBackgroundColor(theme)
}

/** The theme's overrides with anything malformed dropped, so stored junk can't inject CSS. */
export const sanitizeCustomization = (value: unknown): ThemeCustomization => {
  if (!value || typeof value !== 'object') return {}
  const source = value as Record<string, unknown>
  const clean: ThemeCustomization = {}
  if (typeof source.fontId === 'string' && getCuratedFontFamily(source.fontId)) {
    clean.fontId = source.fontId
  }
  for (const slot of COLOR_SLOTS) {
    if (isHexColor(source[slot])) clean[slot] = (source[slot] as string).toLowerCase()
  }
  return clean
}

export const hasCustomization = (value: unknown): boolean =>
  Object.keys(sanitizeCustomization(value)).length > 0

/**
 * CSS for one theme's color overrides, or '' when there are none. It sets both
 * the camelCase variables the desktop UI reads and the kebab-case ones
 * @muyajs/core reads. Fonts are not here: muya sets its font inline, so the
 * editor passes the override in through its options instead.
 */
export const buildCustomizationCss = (theme: string, value: unknown): string => {
  const custom = sanitizeCustomization(value)
  const dark = isDarkTheme(theme)
  const vars: string[] = []
  const rules: string[] = []
  const set = (names: string[], color: string): void => {
    for (const name of names) vars.push(`  ${name}: ${color};`)
  }

  if (custom.textColor) {
    const text = custom.textColor
    set(['--editorColor', '--editor-color', '--strongColor', '--strong-color'], text)
    set(['--editorColor80', '--editor-color-80'], rgba(text, 0.9))
    set(['--editorColor50', '--editor-color-50', '--blockquoteTextColor', '--blockquote-text-color'], rgba(text, 0.65))
  }
  if (custom.headingColor) {
    set(['--headingColor'], custom.headingColor)
    for (let level = 1; level <= 6; level++) {
      set([`--h${level}Color`, `--h${level}-color`], custom.headingColor)
    }
  }
  if (custom.accentColor) {
    const accent = custom.accentColor
    set(['--themeColor', '--theme-color', '--linkColor', '--link-color', '--focusColor'], accent)
    set(['--listMarkerColor', '--list-marker-color', '--blockquoteBorderColor', '--blockquote-border-color'], accent)
    for (const step of [90, 80, 70, 60, 50, 40, 30, 20, 10]) {
      set([`--themeColor${step}`], rgba(accent, step / 100))
    }
    set(['--buttonPrimaryBgColor', '--buttonPrimaryBgColorHover', '--buttonPrimaryBgColorActive'], accent)
    set(['--buttonPrimaryFontColor'], readableOn(accent))
  }
  if (custom.highlightColor) {
    const wash = rgba(custom.highlightColor, dark ? 0.35 : 0.55)
    set(['--highlightColor', '--highlight-color'], wash)
    rules.push(`mark {\n  background-color: ${wash};\n  color: inherit;\n}`)
  }
  if (custom.backgroundColor) {
    set(['--editorBgColor', '--editor-bg-color'], custom.backgroundColor)
  }

  if (!vars.length && !rules.length) return ''
  // Doubled :root outranks the theme sheet regardless of which <style> loads last.
  const blocks = vars.length ? [`:root:root {\n${vars.join('\n')}\n}`] : []
  return `@media not print {\n${[...blocks, ...rules].join('\n')}\n}`
}
