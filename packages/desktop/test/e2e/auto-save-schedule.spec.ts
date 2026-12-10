import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { launchElectron, waitForEditor, waitForMenuReady } from './helpers'

// The tab menu is native, which a headless run cannot click, so main answers
// every popup with its "Scheduled Autosave..." entry.
const answerTabMenusWithSchedule = (app: ElectronApplication) =>
  app.evaluate(({ ipcMain }) => {
    ipcMain.removeAllListeners('mt::menu::popup')
    ipcMain.on('mt::menu::popup', (event, template: Array<{ id?: string }>) => {
      const item = template.find((entry) => entry?.id?.startsWith('scheduledAutoSave'))
      if (item) setTimeout(() => event.sender.send('mt::menu::click', { id: item.id }), 30)
    })
  })

const scheduleTab = async(page: Page, filename: string): Promise<void> => {
  const tab = page.locator('.tabs-container li', { hasText: filename })
  await tab.dispatchEvent('contextmenu', { clientX: 10, clientY: 10 })
  const dialog = page.locator('.auto-save-schedule-dialog .el-dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('.el-switch').click()
  await dialog.locator('.button-primary').click()
  await expect(dialog).toBeHidden()
}

test('scheduled autosave is saved for every file that has one', async() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskbuddy-e2e-autosave-'))
  const first = path.join(dir, 'first.md')
  const second = path.join(dir, 'second.md')
  fs.writeFileSync(first, '# First\n')
  fs.writeFileSync(second, '# Second\n')

  const { app, page } = await launchElectron([first, second])
  try {
    await waitForEditor(page)
    await waitForMenuReady(app)
    await expect(page.locator('.tabs-container li')).toHaveCount(2)
    await answerTabMenusWithSchedule(app)

    await scheduleTab(page, 'first.md')
    await scheduleTab(page, 'second.md')

    const userData = await app.evaluate(({ app }) => app.getPath('userData'))
    await expect
      .poll(() => {
        const stored = JSON.parse(fs.readFileSync(path.join(userData, 'dataCenter.json'), 'utf8'))
        return Object.keys(stored.autoSaveSchedules ?? {}).sort()
      })
      .toEqual([first, second].sort())
  } finally {
    await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
