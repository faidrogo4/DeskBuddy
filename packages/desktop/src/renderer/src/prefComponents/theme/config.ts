import { ANIMATED_THEMES } from 'common/animatedThemes'

export type ThemeGroup = 'light' | 'dark' | 'custom' | 'animated'

export interface ThemeDescriptor {
  name: string
  group: ThemeGroup
}

export const themes: ReadonlyArray<ThemeDescriptor> = [
  // Light Themes (alphabetical)
  { name: 'ayu-light', group: 'light' },
  { name: 'light', group: 'light' },
  { name: 'catppuccin-latte', group: 'light' },
  { name: 'everforest-light', group: 'light' },
  { name: 'graphite', group: 'light' },
  { name: 'gruvbox-light', group: 'light' },
  { name: 'rose-pine-dawn', group: 'light' },
  { name: 'solarized-light', group: 'light' },
  { name: 'tokyo-night-light', group: 'light' },
  { name: 'ulysses', group: 'light' },
  // Dark Themes (alphabetical)
  { name: 'ayu-dark', group: 'dark' },
  { name: 'ayu-mirage', group: 'dark' },
  { name: 'dark', group: 'dark' },
  { name: 'catppuccin-mocha', group: 'dark' },
  { name: 'cyberdream', group: 'dark' },
  { name: 'dracula', group: 'dark' },
  { name: 'everforest-dark', group: 'dark' },
  { name: 'gruvbox-dark', group: 'dark' },
  { name: 'horizon-dark', group: 'dark' },
  { name: 'kanagawa', group: 'dark' },
  { name: 'material-dark', group: 'dark' },
  { name: 'monokai-pro', group: 'dark' },
  { name: 'nightfox', group: 'dark' },
  { name: 'nord', group: 'dark' },
  { name: 'one-dark', group: 'dark' },
  { name: 'oxocarbon-dark', group: 'dark' },
  { name: 'palenight', group: 'dark' },
  { name: 'rose-pine', group: 'dark' },
  { name: 'rose-pine-moon', group: 'dark' },
  { name: 'solarized-dark', group: 'dark' },
  { name: 'synthwave-84', group: 'dark' },
  { name: 'tokyo-night', group: 'dark' },
  { name: 'tokyo-night-storm', group: 'dark' },
  // DeskBuddy custom themes
  { name: 'caret-light', group: 'custom' },
  { name: 'caret-dark', group: 'custom' },
  { name: 'spine-light', group: 'custom' },
  { name: 'spine-dark', group: 'custom' },
  ...ANIMATED_THEMES.map((def): ThemeDescriptor => ({ name: def.id, group: 'animated' }))
]

// Ids whose menu label key isn't their camelCased id (historical names).
const LABEL_KEY_OVERRIDES: Readonly<Record<string, string>> = {
  light: 'cadmiumLight',
  dark: 'cadmiumDark',
  graphite: 'graphiteLight',
  ulysses: 'ulyssesLight'
}

/** The `menu.theme.*` i18n key naming `themeId`, shared by the menu and Preferences. */
export const getThemeLabelKey = (themeId: string): string =>
  LABEL_KEY_OVERRIDES[themeId] ?? themeId.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())

// getAutoSwitchThemeOptions removed - no longer needed
// We now use a boolean toggle for followSystemTheme instead of a dropdown
