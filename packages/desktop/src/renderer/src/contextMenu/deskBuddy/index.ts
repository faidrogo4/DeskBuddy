import { normalizeBuddyName } from 'common/deskBuddy'
import { popupContextMenu, type ContextMenuItem } from '../popupMenu'
import { usePreferencesStore } from '@/store/preferences'
import { t } from '@/i18n'
import { CHARACTER_IDS, characterFor, type CharacterId } from '@/components/deskBuddy/characters'

const setVisible = (visible: boolean): void => {
  usePreferencesStore().SET_SINGLE_PREFERENCE({ type: 'deskBuddyVisible', value: visible })
}

/**
 * "<name> - Desk Buddy" with a submenu to hide or show the buddy. The main
 * process builds the same entry for the editor's own context menu (see
 * main/contextMenu/editor/deskBuddy.ts); keep the two in step.
 */
export const getDeskBuddyMenuItem = (): ContextMenuItem => {
  const preferences = usePreferencesStore()
  const name = normalizeBuddyName(preferences.deskBuddyName)
  const visible = preferences.deskBuddyVisible
  return {
    id: 'deskBuddy',
    label: t('deskBuddy.menu.title', { name }),
    submenu: [
      {
        id: 'deskBuddyToggle',
        label: visible ? t('deskBuddy.menu.hide', { name }) : t('deskBuddy.menu.show', { name }),
        click: () => setVisible(!visible)
      }
    ]
  }
}

/**
 * Context menu for right-clicks on the document area that no editor handles:
 * page margins, the empty-state page, non-editable blocks.
 */
export const showMainAreaContextMenu = (event: MouseEvent): void => {
  popupContextMenu([getDeskBuddyMenuItem()], { x: event.clientX, y: event.clientY })
}

/**
 * Context menu for a right-click on the buddy itself: customize it, turn it
 * into another character, switch the pixel style, or hide it.
 */
export const showBuddyContextMenu = (
  event: MouseEvent,
  onCustomize: () => void,
  onPickCharacter: (id: CharacterId) => void
): void => {
  const preferences = usePreferencesStore()
  const name = normalizeBuddyName(preferences.deskBuddyName)
  const current = characterFor(preferences.deskBuddyCharacter).id
  const pixelStyle = preferences.deskBuddyPixelStyle === true
  popupContextMenu(
    [
      { id: 'deskBuddyCustomize', label: t('deskBuddy.menu.customize', { name }), click: onCustomize },
      {
        id: 'deskBuddyCharacter',
        label: t('deskBuddy.menu.character'),
        submenu: CHARACTER_IDS.map((id) => ({
          id: `deskBuddyCharacter-${id}`,
          label: t(`deskBuddy.characters.${id}`),
          type: 'radio',
          checked: id === current,
          click: () => onPickCharacter(id)
        }))
      },
      {
        id: 'deskBuddyPixelStyle',
        label: t('deskBuddy.menu.pixelStyle'),
        type: 'checkbox',
        checked: pixelStyle,
        click: () =>
          preferences.SET_SINGLE_PREFERENCE({ type: 'deskBuddyPixelStyle', value: !pixelStyle })
      },
      { type: 'separator' },
      { id: 'deskBuddyHide', label: t('deskBuddy.menu.hide', { name }), click: () => setVisible(false) }
    ],
    { x: event.clientX, y: event.clientY }
  )
}

/**
 * Whether a right-click should get the document-area menu: anything not
 * already handled elsewhere (editable text gets the main process's editor
 * menu, tabs and CodeMirror cancel the event themselves).
 */
export const wantsMainAreaMenu = (event: MouseEvent): boolean => {
  if (event.defaultPrevented) return false
  const target = event.target
  if (!(target instanceof Element)) return false
  if (target instanceof HTMLElement && target.isContentEditable) return false
  return !target.closest(
    'input, textarea, select, .CodeMirror, .title-bar, .editor-tabs, .el-dialog, .el-popper'
  )
}
