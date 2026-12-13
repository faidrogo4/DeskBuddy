import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { launchElectron, sendIpcToRenderer, waitForEditor, waitForMenuReady } from './helpers'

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

const storedSchedulePaths = (userData: string): string[] => {
  const stored = JSON.parse(fs.readFileSync(path.join(userData, 'dataCenter.json'), 'utf8'))
  return Object.keys(stored.autoSaveSchedules ?? {}).sort()
}

const launchWithScheduledFile = async() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskbuddy-e2e-autosave-'))
  const original = path.join(dir, 'original.md')
  fs.writeFileSync(original, '# Original\n')
  const { app, page } = await launchElectron([original])
  await waitForEditor(page)
  await waitForMenuReady(app)
  await answerTabMenusWithSchedule(app)
  await scheduleTab(page, 'original.md')
  const userData = await app.evaluate(({ app }) => app.getPath('userData'))
  await expect.poll(() => storedSchedulePaths(userData)).toEqual([original])
  return { dir, original, app, page, userData }
}

test('Save As keeps the original file\'s schedule and gives the copy one', async() => {
  const { dir, original, app, page, userData } = await launchWithScheduledFile()
  const copy = path.join(dir, 'copy.md')
  try {
    await app.evaluate(({ dialog }, target) => {
      ;(dialog as unknown as { showSaveDialog: unknown }).showSaveDialog = async() => ({
        canceled: false,
        filePath: target
      })
    }, copy)
    await sendIpcToRenderer(app, 'mt::editor-ask-file-save-as')

    await expect.poll(() => fs.existsSync(copy)).toBe(true)
    await expect.poll(() => storedSchedulePaths(userData)).toEqual([copy, original].sort())
    await expect(
      page.locator('.tabs-container li', { hasText: 'copy.md' }).locator('.schedule-icon')
    ).toBeVisible()
  } finally {
    await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('renaming a file moves its schedule', async() => {
  const { dir, app, page, userData } = await launchWithScheduledFile()
  const renamed = path.join(dir, 'renamed.md')
  try {
    await page.evaluate(() => {
      const root = document.querySelector('#app') as Element & {
        __vue_app__: {
          config: {
            globalProperties: { $pinia: { _s: Map<string, { RENAME(name: string): void }> } }
          }
        }
      }
      root.__vue_app__.config.globalProperties.$pinia._s.get('editor')?.RENAME('renamed.md')
    })

    await expect.poll(() => fs.existsSync(renamed)).toBe(true)
    await expect.poll(() => storedSchedulePaths(userData)).toEqual([renamed])
    await expect(
      page.locator('.tabs-container li', { hasText: 'renamed.md' }).locator('.schedule-icon')
    ).toBeVisible()
  } finally {
    await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
