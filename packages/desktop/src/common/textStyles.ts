/**
 * Named text styles: a style the user defines once (say "Notification green":
 * green and bold) and then applies to text with its shortcut or the editor's
 * right-click menu.
 *
 * Styled text is saved as `<span class="textstyle-<id>">…</span>`, so the
 * Markdown names the style rather than copying its look: editing a style
 * restyles everything already marked with it, and other Markdown apps show
 * the text plain. A style's `id` is fixed when it is created, so renaming it
 * keeps existing text attached.
 */

export type TextStyleSize = 'small' | 'normal' | 'large' | 'larger'

export interface TextStyle {
  id: string
  name: string
  /** CSS color, or null to keep the theme's text color. */
  color: string | null
  bold: boolean
  italic: boolean
  underline: boolean
  size: TextStyleSize
}

/** Styles beyond this have no shortcut slot. */
export const MAX_TEXT_STYLES = 9

export const TEXT_STYLE_CLASS_PREFIX = 'textstyle-'

/** Command for the style at `slot` (1-based) in the user's list. */
export const textStyleCommandId = (slot: number): string => `format.text-style-${slot}`

export const TEXT_STYLE_COMMAND_IDS: readonly string[] = Array.from({ length: MAX_TEXT_STYLES }, (_, i) =>
  textStyleCommandId(i + 1)
)

/** The 1-based slot `id` names, or null when it is not a text style command. */
export const textStyleSlot = (commandId: string): number | null => {
  const match = /^format\.text-style-(\d)$/.exec(commandId)
  const slot = match ? Number(match[1]) : 0
  return slot >= 1 && slot <= MAX_TEXT_STYLES ? slot : null
}

export const textStyleClass = (id: string): string => `${TEXT_STYLE_CLASS_PREFIX}${id}`

const SIZE_EM: Record<TextStyleSize, number | null> = {
  small: 0.85,
  normal: null,
  large: 1.2,
  larger: 1.45
}

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/

export const isTextStyle = (value: unknown): value is TextStyle => {
  const s = value as Partial<TextStyle> | null
  return (
    !!s &&
    typeof s.id === 'string' &&
    ID_PATTERN.test(s.id) &&
    typeof s.name === 'string' &&
    (s.color === null || typeof s.color === 'string') &&
    typeof s.bold === 'boolean' &&
    typeof s.italic === 'boolean' &&
    typeof s.underline === 'boolean' &&
    typeof s.size === 'string' &&
    s.size in SIZE_EM
  )
}

/**
 * The well-formed styles in `value`, for reading a stored preference. Returns
 * fresh plain objects, so lists built from the result can be sent over IPC
 * even when `value` is reactive store state, whose proxies IPC cannot clone.
 */
export const readTextStyles = (value: unknown): TextStyle[] => {
  if (!Array.isArray(value)) return []
  return value
    .filter(isTextStyle)
    .map(({ id, name, color, bold, italic, underline, size }) => ({
      id,
      name,
      color,
      bold,
      italic,
      underline,
      size
    }))
}

/** A class-safe id for a new style named `name` that no style in `taken` uses. */
export const newTextStyleId = (name: string, taken: Iterable<string>): string => {
  const used = new Set(taken)
  const base =
    name
      .normalize('NFKD')
      // Accents separate from their letters under NFKD; drop them so `ü` gives `u`.
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'style'
  let id = base
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`
  return id
}

// A user-typed color ends up inside a stylesheet, so anything that could close
// the declaration or the rule is refused.
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|rgba|hsl|hsla)\([0-9.,%\s/]+\))$/i

/** The style's colour when it is safe to put in a stylesheet, else null. */
export const safeTextStyleColor = (style: TextStyle): string | null => {
  const color = style.color?.trim()
  return color && SAFE_COLOR.test(color) ? color : null
}

const declarations = (style: TextStyle): string[] => {
  const out: string[] = []
  const color = safeTextStyleColor(style)
  if (color) out.push(`color: ${color}`)
  if (style.bold) out.push('font-weight: 700')
  if (style.italic) out.push('font-style: italic')
  if (style.underline) out.push('text-decoration: underline')
  const em = SIZE_EM[style.size]
  if (em) out.push(`font-size: ${em}em`)
  return out
}

/** The style's look as inline CSS, for previews. */
export const textStyleDeclarations = (style: TextStyle): string => declarations(style).join('; ')

/**
 * CSS giving each style its look. `scope` is the selector the rules are
 * limited to, e.g. the editor root, or none for an exported document.
 */
export const textStyleCss = (styles: readonly TextStyle[], scope = ''): string =>
  styles
    .map((style) => {
      const body = declarations(style)
      if (!body.length) return ''
      const selector = `${scope ? `${scope} ` : ''}span.${textStyleClass(style.id)}`
      return `${selector} { ${body.join('; ')}; }`
    })
    .filter(Boolean)
    .join('\n')
