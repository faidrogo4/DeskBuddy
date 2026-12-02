import type { MenuItemConstructorOptions } from 'electron'
import { normalizeBuddyName } from 'common/deskBuddy'
import { t } from '../../i18n'

export interface DeskBuddyMenuState {
  name: unknown
  visible: boolean
  setVisible: (visible: boolean) => void
}

/**
 * "<name> - Desk Buddy" with a submenu to hide or show the buddy, for the
 * editor's context menu. The renderer builds the same entry for the rest of
 * the document area (renderer/src/contextMenu/deskBuddy); keep the two in step.
 */
export const getDeskBuddyMenuItem = ({
  name,
  visible,
  setVisible
}: DeskBuddyMenuState): MenuItemConstructorOptions => {
  const buddyName = normalizeBuddyName(name)
  return {
    id: 'deskBuddyMenuItem',
    label: t('deskBuddy.menu.title', { name: buddyName }),
    submenu: [
      {
        id: 'deskBuddyToggleMenuItem',
        label: visible
          ? t('deskBuddy.menu.hide', { name: buddyName })
          : t('deskBuddy.menu.show', { name: buddyName }),
        click: () => setVisible(!visible)
      }
    ]
  }
}
