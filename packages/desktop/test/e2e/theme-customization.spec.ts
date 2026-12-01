import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import { clickMenuById, launchWithMarkdown } from './helpers'

const SAMPLE = '# Notes\n\nA paragraph with [a link](https://example.com).\n'

const readEditor = async(
  page: Page
): Promise<{ font: string; link: string; scene: boolean; sceneClass: boolean }> =>
  await page.evaluate(() => {
    const paragraph = document.querySelector('.mu-paragraph') as HTMLElement
    const link = document.querySelector('.mu-container a, .mu-link') as HTMLElement | null
    return {
      font: getComputedStyle(paragraph).fontFamily.split(',')[0].replace(/"/g, '').trim(),
      link: link ? getComputedStyle(link).color : '',
      scene: !!document.querySelector('canvas.animated-background'),
      sceneClass: document.body.classList.contains('animated-scene')
    }
  })

const openThemePreferences = async(app: ElectronApplication): Promise<Page> => {
  const opened = app.waitForEvent('window')
  await app.evaluate(({ Menu }) => {
    type Item = Electron.MenuItem
    const find = (items: Item[]): Item | undefined => {
      for (const item of items) {
        if (/Preferences/.test(item.label)) return item
        const nested = item.submenu ? find(item.submenu.items) : undefined
        if (nested) return nested
      }
      return undefined
    }
    find(Menu.getApplicationMenu()?.items ?? [])?.click()
  })
  const pref = await opened
  await pref.waitForLoadState('domcontentloaded')
  await pref.evaluate(() => {
    location.hash = '#/preference/theme'
  })
  await pref.waitForSelector('[data-testid=theme-customizer]')
  return pref
}

test.describe('theme customization', () => {
  test('applies saved overrides to the editor and Reset restores the original theme', async() => {
    const { app, page } = await launchWithMarkdown(SAMPLE, {
      preferences: {
        theme: 'light',
        followSystemTheme: false,
        themeCustomizations: { light: { fontId: 'lora', accentColor: '#3152d4' } }
      }
    })
    try {
      await expect.poll(async() => (await readEditor(page)).font).toBe('Lora')
      expect((await readEditor(page)).link).toBe('rgb(49, 82, 212)')

      const pref = await openThemePreferences(app)
      await pref.click('[data-testid=theme-reset]')
      await pref.click('[data-testid=theme-reset-confirm]')

      await expect.poll(async() => (await readEditor(page)).font).toBe('Open Sans')
      expect((await readEditor(page)).link).toBe('rgb(201, 62, 40)')
      await expect(pref.locator('[data-testid=theme-reset]')).toBeDisabled()
    } finally {
      await app.close()
    }
  })

  test('an animated theme mounts its scene and removes it when switching away', async() => {
    const { app, page } = await launchWithMarkdown(SAMPLE, {
      preferences: { theme: 'starfall', followSystemTheme: false }
    })
    try {
      await expect.poll(async() => (await readEditor(page)).scene).toBe(true)
      expect((await readEditor(page)).sceneClass).toBe(true)

      await clickMenuById(app, 'light')
      await expect.poll(async() => (await readEditor(page)).scene).toBe(false)
      expect((await readEditor(page)).sceneClass).toBe(false)
    } finally {
      await app.close()
    }
  })
})
