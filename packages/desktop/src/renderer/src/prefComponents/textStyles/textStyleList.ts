import { MAX_TEXT_STYLES, newTextStyleId, type TextStyle } from 'common/textStyles'

const FIRST_COLOR = '#2e9d4f'

/** Colours offered for a style; the picker also takes any custom colour. */
export const TEXT_STYLE_COLORS: readonly string[] = [
  FIRST_COLOR,
  '#d93f3f',
  '#e67e22',
  '#c9a100',
  '#2f7de1',
  '#8e44ad',
  '#c2185b',
  '#00897b',
  '#7f8c8d'
]

// Every edit returns a new array: the preferences store only persists a value
// it is handed, so mutating the stored one in place would never be saved.

/** `styles` with a new bold style named `name`, in the first colour no style uses yet. */
export const addTextStyle = (styles: readonly TextStyle[], name: string): TextStyle[] => {
  const trimmed = name.trim()
  if (!trimmed || styles.length >= MAX_TEXT_STYLES) return [...styles]
  const used = new Set(styles.map((style) => style.color))
  return [
    ...styles,
    {
      id: newTextStyleId(trimmed, styles.map((style) => style.id)),
      name: trimmed,
      color: TEXT_STYLE_COLORS.find((color) => !used.has(color)) ?? FIRST_COLOR,
      bold: true,
      italic: false,
      underline: false,
      size: 'normal'
    }
  ]
}

/** `styles` with the one at `index` changed. Its id never changes, so text already marked with it keeps the style. */
export const updateTextStyle = (
  styles: readonly TextStyle[],
  index: number,
  patch: Partial<Omit<TextStyle, 'id'>>
): TextStyle[] => styles.map((style, i) => (i === index ? { ...style, ...patch } : style))

/** `styles` with the one at `index` moved `delta` places, which also moves it to that place's shortcut. */
export const moveTextStyle = (styles: readonly TextStyle[], index: number, delta: number): TextStyle[] => {
  const to = index + delta
  if (to < 0 || to >= styles.length || index < 0 || index >= styles.length) return [...styles]
  const next = [...styles]
  next.splice(to, 0, ...next.splice(index, 1))
  return next
}

export const removeTextStyle = (styles: readonly TextStyle[], index: number): TextStyle[] =>
  styles.filter((_, i) => i !== index)
