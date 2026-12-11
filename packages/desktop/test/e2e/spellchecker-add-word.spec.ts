import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import { launchWithMarkdown } from './helpers'

// Preferences › Spelling: the custom dictionary can be filled by typing a word,
// not only by right-clicking a misspelling in the editor.

const ROWS = '.pref-spellchecker .el-table__body tr'

test.describe('Spell checker custom dictionary', () => {
  test.skip(process.platform === 'darwin', 'macOS uses the system dictionary')

  let app: ElectronApplication
  let settings: Page

  test.beforeEach(async() => {
    const launched = await launchWithMarkdown('# Spelling\n\nSome text.\n', {
      preferences: { spellcheckerEnabled: true }
    })
    app = launched.app
    const opened = app.waitForEvent('window')
    await app.evaluate(({ ipcMain }) => {
      ipcMain.emit('app-create-settings-window', 'spelling')
    })
    settings = await opened
    await settings.waitForSelector('.pref-spellchecker .add-word', { timeout: 15000 })
  })

  test.afterEach(async() => {
    if (app) await app.close()
  })

  test('adds a typed word, then refuses it a second time', async() => {
    const input = settings.locator('.add-word input')
    const button = settings.locator('.add-word button')
    await expect(button).toBeDisabled()

    await input.fill('  Zorblax ')
    await button.click()

    await expect(settings.locator(ROWS, { hasText: 'Zorblax' })).toHaveCount(1)
    await expect(input).toHaveValue('')
    await expect
      .poll(() =>
        app.evaluate(({ session }) => session.defaultSession.listWordsInSpellCheckerDictionary())
      )
      .toContain('Zorblax')

    await input.fill('Zorblax')
    await input.press('Enter')
    await expect(settings.locator('.add-word-error')).toContainText('Zorblax')
    await expect(settings.locator(ROWS, { hasText: 'Zorblax' })).toHaveCount(1)

    // Typing again clears the message.
    await input.fill('two words')
    await expect(settings.locator('.add-word-error')).toHaveCount(0)
    await button.click()
    await expect(settings.locator('.add-word-error')).toBeVisible()
    await expect(settings.locator(ROWS, { hasText: 'two words' })).toHaveCount(0)
  })
})
