import { readTextStyles, safeTextStyleColor, textStyleCss, type TextStyle } from 'common/textStyles'

const STYLE_ID = 'text-styles'

/** Gives each named text style its look in the editor, replacing the previous sheet. */
export const applyTextStyleSheet = (value: readonly TextStyle[]): void => {
  const styles = readTextStyles(value)
  // The caret takes the colour of the style it is typing in (textStyleGuard.ts).
  const caretCss = styles.flatMap((style) => {
    const color = safeTextStyleColor(style)
    return color ? [`.editor-component[data-text-style-caret="${style.id}"] { caret-color: ${color}; }`] : []
  })
  const css = [textStyleCss(styles, '.editor-component'), ...caretCss].filter(Boolean).join('\n')
  let sheet = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!css) {
    sheet?.remove()
    return
  }
  if (!sheet) {
    sheet = document.createElement('style')
    sheet.id = STYLE_ID
    document.head.appendChild(sheet)
  }
  sheet.textContent = css
}
