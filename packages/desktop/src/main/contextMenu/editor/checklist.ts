import { ipcMain, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import type { ChecklistColumnsAction, ChecklistMenuContext, CloseOutKind } from '@shared/types/ipc'
import { t } from '../../i18n'

/**
 * The editor reports what a right-click landed on before Electron's
 * `context-menu` event reaches the main process: it sends synchronously from
 * its own `contextmenu` listener, which runs first. Kept per window.
 */
const contexts = new Map<number, { context: ChecklistMenuContext; at: number }>()
/** A report older than this belongs to an earlier right-click. */
const STALE_MS = 2000

export const registerChecklistContextHandler = (): void => {
  ipcMain.on('mt::editor-checklist-context', (event, context: ChecklistMenuContext) => {
    contexts.set(event.sender.id, { context, at: Date.now() })
    event.returnValue = true
  })
}

/** The latest report from `win`'s editor, used once. */
export const takeChecklistContext = (win: BrowserWindow): ChecklistMenuContext | null => {
  const id = win.webContents.id
  const entry = contexts.get(id)
  contexts.delete(id)
  return entry && Date.now() - entry.at < STALE_MS ? entry.context : null
}

const closeOut = (kind: CloseOutKind): MenuItemConstructorOptions['click'] =>
  (_menuItem, targetWindow) => {
    ;(targetWindow as BrowserWindow | undefined)?.webContents.send('mt::cm-close-out', kind)
  }

/**
 * "Close out selected items", "Close out this list" and "Close out everything
 * before today", where they would close something.
 */
export const getCloseOutMenuItems = (context: ChecklistMenuContext | null): MenuItemConstructorOptions[] => {
  const items: MenuItemConstructorOptions[] = []
  if (context?.selectedOpen) {
    items.push({
      id: 'closeOutSelectedMenuItem',
      label: t('contextMenu.closeOutSelected', { count: context.selectedOpen }),
      click: closeOut('selected')
    })
  }
  if (context?.listOpen) {
    items.push({
      id: 'closeOutListMenuItem',
      label: t('contextMenu.closeOutList', { count: context.listOpen }),
      click: closeOut('list')
    })
  }
  if (context?.beforeToday) {
    items.push({
      id: 'closeOutBeforeTodayMenuItem',
      label: t('contextMenu.closeOutBeforeToday', { count: context.beforeToday }),
      click: closeOut('beforeToday')
    })
  }
  return items
}

const checklistColumns = (action: ChecklistColumnsAction): MenuItemConstructorOptions['click'] =>
  (_menuItem, targetWindow) => {
    ;(targetWindow as BrowserWindow | undefined)?.webContents.send('mt::cm-checklist-columns', action)
  }

/** Add a checklist beside the right-clicked one, or split its section back into single checklists. */
export const getChecklistColumnMenuItems = (context: ChecklistMenuContext | null): MenuItemConstructorOptions[] => {
  const columns = context?.columns ?? 0
  if (!columns) return []
  const items: MenuItemConstructorOptions[] = [
    {
      id: 'addChecklistColumnMenuItem',
      label: t('contextMenu.addChecklistColumn'),
      click: checklistColumns('add')
    }
  ]
  if (columns > 1) {
    items.push(
      {
        id: 'breakOutChecklistMenuItem',
        label: t('contextMenu.breakOutChecklist'),
        click: checklistColumns('breakOut')
      },
      {
        id: 'breakOutAllChecklistsMenuItem',
        label: t('contextMenu.breakOutAllChecklists', { count: columns }),
        click: checklistColumns('breakOutAll')
      }
    )
  }
  return items
}
