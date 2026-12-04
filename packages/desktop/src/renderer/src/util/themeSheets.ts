import {
  dark,
  graphite,
  materialDark,
  oneDark,
  ulysses,
  // New gogh themes - Dark
  dracula,
  nord,
  catppuccinMocha,
  gruvboxDark,
  tokyoNight,
  tokyoNightStorm,
  solarizedDark,
  ayuDark,
  ayuMirage,
  everforestDark,
  rosePine,
  rosePineMoon,
  monokaiPro,
  synthwave84,
  horizonDark,
  palenight,
  oxocarbonDark,
  kanagawa,
  nightfox,
  cyberdream,
  // New gogh themes - Light
  catppuccinLatte,
  gruvboxLight,
  tokyoNightLight,
  solarizedLight,
  ayuLight,
  everforestLight,
  rosePineDawn,
  // DeskBuddy custom themes
  caretLight,
  caretDark,
  spineLight,
  spineDark
} from './themeColor'
import { getAnimatedTheme } from 'common/animatedThemes'
import { buildAnimatedThemeCss } from '../animatedThemes/themeCss'

// The default light theme's colors live in styles/index.css; its sheet only
// maps the variables muya reads onto them.
const LIGHT_THEME_SHEET =
  ':root {\n  --theme-color: var(--themeColor);\n  --highlight-color: var(--highlightColor);\n  --link-color: var(--linkColor);\n  --blockquote-border-color: var(--blockquoteBorderColor);\n}'

const THEME_SHEETS: ReadonlyMap<string, () => string> = new Map([
  ['light', () => LIGHT_THEME_SHEET],
  ['dark', dark],
  ['material-dark', materialDark],
  ['ulysses', ulysses],
  ['graphite', graphite],
  ['one-dark', oneDark],
  ['dracula', dracula],
  ['nord', nord],
  ['catppuccin-mocha', catppuccinMocha],
  ['gruvbox-dark', gruvboxDark],
  ['tokyo-night', tokyoNight],
  ['tokyo-night-storm', tokyoNightStorm],
  ['solarized-dark', solarizedDark],
  ['ayu-dark', ayuDark],
  ['ayu-mirage', ayuMirage],
  ['everforest-dark', everforestDark],
  ['rose-pine', rosePine],
  ['rose-pine-moon', rosePineMoon],
  ['monokai-pro', monokaiPro],
  ['synthwave-84', synthwave84],
  ['horizon-dark', horizonDark],
  ['palenight', palenight],
  ['oxocarbon-dark', oxocarbonDark],
  ['kanagawa', kanagawa],
  ['nightfox', nightfox],
  ['cyberdream', cyberdream],
  ['catppuccin-latte', catppuccinLatte],
  ['gruvbox-light', gruvboxLight],
  ['tokyo-night-light', tokyoNightLight],
  ['solarized-light', solarizedLight],
  ['ayu-light', ayuLight],
  ['everforest-light', everforestLight],
  ['rose-pine-dawn', rosePineDawn],
  ['caret-light', caretLight],
  ['caret-dark', caretDark],
  ['spine-light', spineLight],
  ['spine-dark', spineDark]
])

/** The stylesheet for a built-in or animated theme, or undefined for an unknown id. */
export const getThemeSheet = (theme: string): string | undefined => {
  const builtIn = THEME_SHEETS.get(theme)
  if (builtIn) return builtIn()
  const animated = getAnimatedTheme(theme)
  return animated ? buildAnimatedThemeCss(animated) : undefined
}
