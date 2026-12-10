import {
  ipcMain,
  type BrowserWindow,
  type Menu,
  type MenuItem,
  type MenuItemConstructorOptions
} from 'electron'
import { COMMANDS } from '../../commands'
import { t } from '../../i18n'
import { TEXT_STYLE_COMMAND_IDS, textStyleCommandId, type TextStyle } from 'common/textStyles'
import type { TextStyleAction } from '@shared/types/ipc'
import { textStyleSwatch } from '../textStyleSwatch'
import type { CommandManager } from '../../commands'

const MENU_ID_FORMAT_MAP: Readonly<Record<string, string>> = Object.freeze({
  strongMenuItem: 'strong',
  emphasisMenuItem: 'em',
  underlineMenuItem: 'u',
  superscriptMenuItem: 'sup',
  subscriptMenuItem: 'sub',
  highlightMenuItem: 'mark',
  inlineCodeMenuItem: 'inline_code',
  strikeMenuItem: 'del',
  hyperlinkMenuItem: 'link',
  imageMenuItem: 'image',
  inlineMathMenuItem: 'inline_math'
})

type Win = BrowserWindow | null | undefined

const format = (win: Win, type: string): void => {
  if (win && win.webContents) {
    win.webContents.send('mt::editor-format-action', { type })
  }
}

export const clearFormat = (win: Win): void => {
  format(win, 'clear')
}

export const emphasis = (win: Win): void => {
  format(win, 'em')
}

export const highlight = (win: Win): void => {
  format(win, 'mark')
}

export const hyperlink = (win: Win): void => {
  format(win, 'link')
}

export const image = (win: Win): void => {
  format(win, 'image')
}

export const inlineCode = (win: Win): void => {
  format(win, 'inline_code')
}

export const inlineMath = (win: Win): void => {
  format(win, 'inline_math')
}

export const strikethrough = (win: Win): void => {
  format(win, 'del')
}

export const strong = (win: Win): void => {
  format(win, 'strong')
}

export const subscript = (win: Win): void => {
  format(win, 'sub')
}

export const superscript = (win: Win): void => {
  format(win, 'sup')
}

export const underline = (win: Win): void => {
  format(win, 'u')
}

// --- Commands -------------------------------------------------------------

const sendTextStyle = (win: Win, action: TextStyleAction): void => {
  if (win && win.webContents) {
    win.webContents.send('mt::editor-text-style', action)
  }
}

/** Toggles the style in `slot` (1-based) of the user's list on the selection. */
export const textStyle = (win: Win, slot: number): void => {
  sendTextStyle(win, { slot })
}

export const clearTextStyle = (win: Win): void => {
  sendTextStyle(win, 'clear')
}

/**
 * The "Text Style" submenu shared by the Format menu and the editor's
 * right-click menu: one item per style with its shortcut, then "Remove Text
 * Style" and a way into Preferences to define styles.
 */
export const getTextStyleMenuItems = (
  styles: readonly TextStyle[],
  acceleratorFor: (commandId: string) => string | null
): MenuItemConstructorOptions[] => {
  const items: MenuItemConstructorOptions[] = styles.slice(0, TEXT_STYLE_COMMAND_IDS.length).map(
    (style, index) => ({
      id: `textStyle${index + 1}MenuItem`,
      label: style.name || t('menu.format.untitledTextStyle'),
      icon: textStyleSwatch(style.color),
      accelerator: acceleratorFor(textStyleCommandId(index + 1)) || undefined,
      click(_menuItem, focusedWindow) {
        textStyle(focusedWindow as BrowserWindow | undefined, index + 1)
      }
    })
  )
  if (!items.length) {
    items.push({ label: t('menu.format.noTextStyles'), enabled: false })
  }
  items.push(
    { type: 'separator' },
    {
      id: 'removeTextStyleMenuItem',
      label: t('menu.format.removeTextStyle'),
      enabled: styles.length > 0,
      click(_menuItem, focusedWindow) {
        clearTextStyle(focusedWindow as BrowserWindow | undefined)
      }
    },
    {
      label: t('menu.format.editTextStyles'),
      click() {
        ipcMain.emit('app-create-settings-window', 'text-styles')
      }
    }
  )
  return items
}

export const loadFormatCommands = (commandManager: CommandManager): void => {
  TEXT_STYLE_COMMAND_IDS.forEach((id, index) => {
    commandManager.add(id, (win: Win) => textStyle(win, index + 1))
  })
  commandManager.add(COMMANDS.FORMAT_CLEAR_FORMAT, clearFormat)
  commandManager.add(COMMANDS.FORMAT_EMPHASIS, emphasis)
  commandManager.add(COMMANDS.FORMAT_HIGHLIGHT, highlight)
  commandManager.add(COMMANDS.FORMAT_HYPERLINK, hyperlink)
  commandManager.add(COMMANDS.FORMAT_IMAGE, image)
  commandManager.add(COMMANDS.FORMAT_INLINE_CODE, inlineCode)
  commandManager.add(COMMANDS.FORMAT_INLINE_MATH, inlineMath)
  commandManager.add(COMMANDS.FORMAT_STRIKE, strikethrough)
  commandManager.add(COMMANDS.FORMAT_STRONG, strong)
  commandManager.add(COMMANDS.FORMAT_SUBSCRIPT, subscript)
  commandManager.add(COMMANDS.FORMAT_SUPERSCRIPT, superscript)
  commandManager.add(COMMANDS.FORMAT_UNDERLINE, underline)
}

// --- IPC events -------------------------------------------------------------

// NOTE: Don't use static `getMenuItemById` here, instead request the menu by
//       window id from `AppMenu` manager.

/**
 * Update format menu entires from given state.
 *
 * @param applicationMenu The application menu instance.
 * @param formats A object map with selected formats.
 */
export const updateFormatMenu = (applicationMenu: Menu, formats: Record<string, boolean>): void => {
  const formatMenuItem: MenuItem = applicationMenu.getMenuItemById('formatMenuItem')!
  formatMenuItem.submenu!.items.forEach((item: MenuItem) => (item.checked = false))
  formatMenuItem.submenu!.items.forEach((item: MenuItem) => {
    if (item.id && formats[MENU_ID_FORMAT_MAP[item.id]!]) {
      item.checked = true
    }
  })
}
