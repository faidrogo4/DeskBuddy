import fs from 'fs'
import path from 'path'
import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import { clickMenuById, launchWithMarkdown } from './helpers'

// "Follow System Theme" is on by default. Picking a theme by hand, from the
// Theme menu or from Preferences › Theme, must turn following off and apply
// the theme rather than being ignored.

const FOLLOWING = {
  followSystemTheme: true,
  theme: 'light',
  lightModeTheme: 'light',
  darkModeTheme: 'dark'
}

const storedPreferences = async(app: ElectronApplication): Promise<Record<string, unknown>> => {
  const userData = await app.evaluate(({ app }) => app.getPath('userData'))
  return JSON.parse(fs.readFileSync(path.join(userData, 'preferences.json'), 'utf8'))
}

const menuItemState = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, menuId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(menuId)
    return item ? { enabled: item.enabled, checked: item.checked } : null
  }, id)

test.describe('Picking a theme while following the system theme', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeEach(async() => {
    const launched = await launchWithMarkdown('# Themes\n\nSome text.\n', {
      preferences: FOLLOWING
    })
    app = launched.app
    page = launched.page
  })

  test.afterEach(async() => {
    if (app) await app.close()
  })

  test('the Theme menu offers every theme and a pick stops following', async() => {
    expect(await menuItemState(app, 'follow-system-theme')).toEqual({
      enabled: true,
      checked: true
    })
    // A real click on a disabled item does nothing, so the item must be enabled.
    expect(await menuItemState(app, 'dracula')).toMatchObject({ enabled: true })

    await clickMenuById(app, 'dracula')

    await expect(page.locator('body')).toHaveClass(/(^|\s)dark(\s|$)/)
    await expect
      .poll(async() => {
        const { theme, followSystemTheme } = await storedPreferences(app)
        return { theme, followSystemTheme }
      })
      .toEqual({ theme: 'dracula', followSystemTheme: false })
    await expect
      .poll(() => menuItemState(app, 'follow-system-theme'))
      .toMatchObject({ checked: false })
    await expect.poll(() => menuItemState(app, 'dracula')).toMatchObject({ checked: true })
  })

  test('clicking a card in Preferences › Theme applies it and stops following', async() => {
    const settingsOpened = app.waitForEvent('window')
    await app.evaluate(({ ipcMain }) => {
      ipcMain.emit('app-create-settings-window', 'theme')
    })
    const settings = await settingsOpened
    await settings.waitForSelector('.pref-theme .theme[data-theme="nord"]', { timeout: 15000 })
    await expect(settings.locator('.pref-theme .theme.disabled')).toHaveCount(0)

    // Following on shows the light/dark pickers beneath the toggle.
    const lightDarkPickers = settings.locator('.pref-theme > .pref-compound-item')
    await expect(lightDarkPickers).toHaveCount(1)

    await settings.click('.pref-theme .theme[data-theme="nord"]')

    await expect(settings.locator('.pref-theme .theme[data-theme="nord"]')).toHaveClass(/active/)
    await expect(lightDarkPickers).toHaveCount(0)
    await expect(page.locator('body')).toHaveClass(/(^|\s)dark(\s|$)/)
    await expect
      .poll(async() => {
        const { theme, followSystemTheme } = await storedPreferences(app)
        return { theme, followSystemTheme }
      })
      .toEqual({ theme: 'nord', followSystemTheme: false })
    await settings.close()
  })
})
