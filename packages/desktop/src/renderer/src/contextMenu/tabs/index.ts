import {
  SEPARATOR,
  getCloseThis,
  getCloseOthers,
  getCloseSaved,
  getCloseAll,
  getRENAME,
  getCopyPath,
  getShowInFolder,
  getAutoSaveSchedule
} from './menuItems'
import { popupContextMenu } from '../popupMenu'
import { useEditorStore } from '@/store/editor'
import { usePreferencesStore } from '@/store/preferences'
import { t } from '@/i18n'
import bus from '@/bus'

type MenuItemShape = {
  type?: string
  click?: (...args: unknown[]) => void
  enabled?: boolean
  [key: string]: unknown
}

const wrapClick = (item: MenuItemShape, tabId: string): MenuItemShape => {
  if (!item || item.type === 'separator') return item
  const click = item.click
  return {
    ...item,
    click: click ? () => click({ _tabId: tabId }, null) : undefined
  }
}

interface ContextMenuClickEvent {
  clientX: number
  clientY: number
}

interface TabLike {
  id: string
  pathname?: string | null
}

export const showContextMenu = (event: ContextMenuClickEvent, tab: TabLike): void => {
  const editorStore = useEditorStore()
  const otherTabs = editorStore.tabs.filter((file) => file.id !== tab.id)
  const splitView = {
    id: 'splitView',
    label: t('contextMenu.tabs.splitView'),
    enabled: otherTabs.length > 0,
    submenu: (['vertical', 'horizontal'] as const).map((direction) => ({
      id: `splitView-${direction}`,
      label: t(`contextMenu.tabs.split${direction === 'vertical' ? 'Vertical' : 'Horizontal'}`),
      submenu: otherTabs.map((file) => ({
        label: file.pathname || file.filename,
        click: () => editorStore.START_SPLIT_VIEW({ tabId: tab.id, otherTabId: file.id, direction })
      }))
    }))
  }
  const closeSplitView = {
    id: 'closeSplitView',
    label: t('contextMenu.tabs.closeSplitView'),
    click: () => editorStore.CLOSE_SPLIT_VIEW(tab.id)
  }
  const currentGroupId = editorStore.tabGroupOf[tab.id]
  const groupLabel = (group: { name: string; color: string }): string =>
    group.name || t('tabGroups.unnamed', { color: t(`tabGroups.colors.${group.color}`) })
  const otherGroups = editorStore.tabGroups.filter((group) => group.id !== currentGroupId)
  const groupItems: MenuItemShape[] = [
    {
      id: 'addToNewGroup',
      label: t('contextMenu.tabs.addToNewGroup'),
      click: () => {
        const groupId = editorStore.CREATE_TAB_GROUP(tab.id)
        bus.emit('TABS::edit-group', groupId)
      }
    },
    {
      id: 'addToGroup',
      label: t('contextMenu.tabs.addToGroup'),
      enabled: otherGroups.length > 0,
      submenu: otherGroups.map((group) => ({
        label: groupLabel(group),
        click: () => editorStore.ADD_TAB_TO_GROUP({ tabId: tab.id, groupId: group.id })
      }))
    },
    ...(currentGroupId
      ? [
        {
          id: 'removeFromGroup',
          label: t('contextMenu.tabs.removeFromGroup'),
          click: () => editorStore.REMOVE_TAB_FROM_GROUP(tab.id)
        }
      ]
      : [])
  ]
  const { pathname } = tab
  const closeThis = getCloseThis()
  const closeOthers = getCloseOthers()
  const closeSaved = getCloseSaved()
  const closeAll = getCloseAll()
  const rename = getRENAME()
  const copyPath = getCopyPath()
  const showInFolder = getShowInFolder()
  const autoSaveSchedule = getAutoSaveSchedule()
  autoSaveSchedule.checked = !!pathname && !!usePreferencesStore().autoSaveSchedules?.[pathname]

  ;([rename, copyPath, showInFolder, autoSaveSchedule] as MenuItemShape[]).forEach((item) => {
    item.enabled = !!pathname
  })

  const items = [
    ...groupItems,
    SEPARATOR,
    splitView,
    ...(editorStore.splitView ? [closeSplitView] : []),
    SEPARATOR,
    closeThis,
    closeOthers,
    closeSaved,
    closeAll,
    SEPARATOR,
    rename,
    copyPath,
    showInFolder,
    SEPARATOR,
    autoSaveSchedule
  ].map((item) => wrapClick(item as MenuItemShape, tab.id))

  popupContextMenu(items, { x: event.clientX, y: event.clientY })
}
