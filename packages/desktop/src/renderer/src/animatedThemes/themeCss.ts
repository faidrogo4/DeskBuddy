import type { AnimatedThemeDef } from 'common/animatedThemes'
import darkPrismTheme from '../assets/themes/prismjs/dark.theme.css?inline'

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

const rgba = (hex: string, alpha: number): string => `rgba(${rgb(hex).join(', ')}, ${alpha})`

/** `a` moved `amount` of the way toward `b`, as hex. */
const mix = (a: string, b: string, amount: number): string => {
  const [x, y] = [rgb(a), rgb(b)]
  return (
    '#' +
    x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, '0')).join('')
  )
}

/**
 * The theme sheet for an animated theme. On its own it is an ordinary opaque
 * theme (what the Preferences window shows). The `body.animated-scene` rules
 * only apply while the scene canvas is mounted: they clear the window chrome
 * and put the text column on the translucent reading surface.
 */
export const buildAnimatedThemeCss = (def: AnimatedThemeDef): string => {
  const { surface, text, dark } = def
  const toward = dark ? '#000000' : '#ffffff'
  const side = mix(surface, toward, 0.25)
  const line = mix(surface, dark ? '#000000' : text, dark ? 0.35 : 0.12)
  const code = mix(surface, text, dark ? 0.1 : 0.06)
  const raised = mix(surface, text, dark ? 0.08 : 0.04)
  const t = (alpha: number): string => rgba(text, alpha)
  const a = (alpha: number): string => rgba(def.accent, alpha)
  const reading = rgba(surface, def.surfaceAlpha)

  const css = `:root {
  --themeColor: ${def.accent};
  --themeColor90: ${a(0.9)};
  --themeColor80: ${a(0.8)};
  --themeColor70: ${a(0.7)};
  --themeColor60: ${a(0.6)};
  --themeColor50: ${a(0.5)};
  --themeColor40: ${a(0.4)};
  --themeColor30: ${a(0.3)};
  --themeColor20: ${a(0.2)};
  --themeColor10: ${a(0.1)};
  --highlightColor: ${rgba(def.highlight, dark ? 0.35 : 0.5)};
  --selectionColor: ${rgba(def.accent, dark ? 0.28 : 0.22)};
  --editorColor: ${text};
  --editorColor80: ${t(0.9)};
  --editorColor60: ${t(0.7)};
  --editorColor50: ${t(0.62)};
  --editorColor40: ${t(0.5)};
  --editorColor30: ${t(0.35)};
  --editorColor10: ${t(0.12)};
  --editorColor04: ${t(0.05)};
  --editorBgColor: ${surface};
  --deleteColor: ${dark ? def.accent : '#c0392b'};
  --iconColor: ${t(0.62)};
  --codeBgColor: ${code};
  --codeBlockBgColor: ${code};
  --codeBlockColor: ${dark ? '#f8f8f2' : text};
  --footnoteBgColor: ${rgba(code, 0.6)};
  --inputBgColor: ${raised};
  --focusColor: var(--themeColor);
  --buttonFontColor: ${t(0.8)};
  --buttonBgColor: ${raised};
  --buttonBorder: 1px solid ${line};
  --buttonShadow: none;
  --buttonFontColorHover: var(--buttonFontColor);
  --buttonBgColorHover: ${code};
  --buttonBorderHover: var(--buttonBorder);
  --buttonFontColorActive: var(--buttonFontColor);
  --buttonBgColorActive: ${side};
  --buttonBorderActive: var(--buttonBorder);
  --buttonPrimaryFontColor: ${def.onAccent};
  --buttonPrimaryBgColor: ${def.accent};
  --buttonPrimaryBorder: none;
  --buttonPrimaryShadow: none;
  --buttonPrimaryFontColorHover: var(--buttonPrimaryFontColor);
  --buttonPrimaryBgColorHover: ${mix(def.accent, '#ffffff', 0.12)};
  --buttonPrimaryBorderHover: var(--buttonPrimaryBorder);
  --buttonPrimaryFontColorActive: var(--buttonPrimaryFontColor);
  --buttonPrimaryBgColorActive: ${mix(def.accent, '#000000', 0.1)};
  --buttonPrimaryBorderActive: var(--buttonPrimaryBorder);
  --buttonPrimaryFocusBorder: none;
  --buttonPrimaryFocusShadow: inset 0 0 0 1px ${rgba(surface, 0.5)}, 0 0 0 1px var(--themeColor);
  --tableBorderColor: ${line};
  --headingColor: ${def.heading};
  --h1Color: var(--headingColor);
  --h2Color: var(--headingColor);
  --h3Color: var(--headingColor);
  --h4Color: var(--headingColor);
  --h5Color: var(--headingColor);
  --h6Color: var(--headingColor);
  --blockquoteTextColor: ${t(0.72)};
  --blockquoteBorderColor: ${def.accent};
  --hrColor: ${line};
  --linkColor: ${def.link};
  --strongColor: ${def.heading};
  --emColor: ${text};
  --listMarkerColor: ${dark ? def.accent : def.link};
  --sideBarColor: ${t(0.78)};
  --sideBarIconColor: var(--iconColor);
  --sideBarTitleColor: ${t(0.92)};
  --sideBarTextColor: ${t(0.6)};
  --sideBarBgColor: ${side};
  --sideBarItemHoverBgColor: ${t(0.06)};
  --itemBgColor: ${raised};
  --floatFontColor: ${t(0.85)};
  --floatBgColor: ${raised};
  --floatHoverColor: ${t(0.06)};
  --floatBorderColor: ${dark ? 'rgba(0, 0, 0, 0.2)' : 'rgba(0, 0, 0, 0.08)'};
  --floatShadow: ${dark ? 'rgba(0, 0, 0, 0.3)' : 'rgba(0, 0, 0, 0.12)'};
  --maskColor: ${dark ? 'rgba(0, 0, 0, 0.6)' : 'rgba(0, 0, 0, 0.25)'};
  --theme-color: var(--themeColor);
  --highlight-color: var(--highlightColor);
  --selection-color: var(--selectionColor);
  --editor-color: var(--editorColor);
  --editor-color-80: var(--editorColor80);
  --editor-color-50: var(--editorColor50);
  --editor-color-30: var(--editorColor30);
  --editor-color-10: var(--editorColor10);
  --editor-color-04: var(--editorColor04);
  --editor-bg-color: var(--editorBgColor);
  --delete-color: var(--deleteColor);
  --icon-color: var(--iconColor);
  --code-block-bg-color: var(--codeBlockBgColor);
  --code-block-color: var(--codeBlockColor);
  --table-border-color: var(--tableBorderColor);
  --input-bg-color: var(--inputBgColor);
  --button-font-color: var(--buttonFontColor);
  --button-bg-color: var(--buttonBgColor);
  --button-border: var(--buttonBorder);
  --button-bg-color-hover: var(--buttonBgColorHover);
  --button-border-hover: var(--buttonBorderHover);
  --button-bg-color-active: var(--buttonBgColorActive);
  --button-border-active: var(--buttonBorderActive);
  --button-border-focus: var(--button-border);
  --float-bg-color: var(--floatBgColor);
  --float-hover-color: var(--floatHoverColor);
  --float-border-color: var(--floatBorderColor);
  --float-shadow: rgb(15 15 15 / 3%) 0 0 0 1px, rgb(15 15 15 / 4%) 0 3px 6px, rgb(15 15 15 / 5%) 0 9px 24px;
  --link-color: var(--linkColor);
  --h1-color: var(--h1Color);
  --h2-color: var(--h2Color);
  --h3-color: var(--h3Color);
  --h4-color: var(--h4Color);
  --h5-color: var(--h5Color);
  --h6-color: var(--h6Color);
  --blockquote-text-color: var(--blockquoteTextColor);
  --blockquote-border-color: var(--blockquoteBorderColor);
  --strong-color: var(--strongColor);
  --em-color: var(--emColor);
  --list-marker-color: var(--listMarkerColor);
  --hr-color: var(--hrColor);
}

::-webkit-scrollbar {
  background: transparent;
}

.title-bar .frameless-titlebar-button > div > svg {
  fill: ${text};
}

.side-bar {
  border-right: 1px solid ${line} !important;
}

.editor-tabs {
  box-shadow: none !important;
}

.tabs-container > li,
.tabs-container > li.active {
  background: var(--editorBgColor) !important;
}

:not(pre) > code[class*='language-'],
pre:not(.CodeMirror-line),
pre[class*='language-'],
pre.mu-code-block {
  background: var(--codeBlockBgColor) !important;
  border: none !important;
}

mark {
  background-color: ${rgba(def.highlight, dark ? 0.35 : 0.5)};
  color: inherit;
}

/* Scene mode: chrome turns clear and reading areas sit on the surface. */
body.animated-scene .editor-with-tabs,
body.animated-scene .tabs-container > li,
body.animated-scene .tabs-container > li.active {
  background: transparent !important;
}

body.animated-scene .side-bar,
body.animated-scene .title-bar-editor-bg,
body.animated-scene .editor-component .mu-container,
body.animated-scene .CodeMirror {
  /* No backdrop-filter: re-blurring a scene that changes every frame
     roughly tripled the CPU cost, and the surface's opacity alone carries
     the contrast guarantee. */
  background: ${reading} !important;
}

body.animated-scene .editor-component .mu-container {
  border-radius: 18px;
  box-shadow: 0 24px 60px -28px rgba(0, 0, 0, ${dark ? 0.6 : 0.35});
}

body.animated-scene :not(pre) > code[class*='language-'],
body.animated-scene pre.mu-code-block {
  background: ${rgba(code, 0.75)} !important;
}
`
  return dark ? `${css}\n${darkPrismTheme}` : css
}
