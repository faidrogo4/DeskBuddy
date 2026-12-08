import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import { launchWithMarkdown } from './helpers'

// Preferences › Theme: hovering a theme card for a moment shows a small mock
// of the editor in that theme, with the live scene behind it for animated ones.

const PREVIEW = '[data-testid="theme-hover-preview"]'

const openThemePreferences = async(app: ElectronApplication): Promise<Page> => {
  const settingsWindow = app.waitForEvent('window')
  await app.evaluate(({ ipcMain }) => {
    ipcMain.emit('app-create-settings-window')
  })
  const settings = await settingsWindow
  await settings.waitForSelector('.pref-container', { timeout: 15000 })
  await settings.evaluate(() => {
    location.hash = '#/preference/theme'
  })
  await settings.waitForSelector('.pref-theme .theme[data-theme="koi-pond"]', { timeout: 15000 })
  return settings
}

const describePreview = (page: Page): Promise<string> =>
  page.evaluate((selector) => {
    const el = document.querySelector(selector) as HTMLElement | null
    if (!el) return 'no preview element in the DOM'
    const box = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
    return JSON.stringify({
      box: [box.left, box.top, box.width, box.height],
      window: [innerWidth, innerHeight],
      opacity: style.opacity,
      display: style.display,
      visibility: style.visibility,
      parent: el.parentElement?.tagName,
      topmost: top ? `${top.tagName}.${top.className}` : null
    })
  }, PREVIEW)

test.describe('Theme hover preview', () => {
  let app: ElectronApplication
  let settings: Page

  test.beforeEach(async() => {
    const launched = await launchWithMarkdown('# Themes\n\nSome text.\n')
    app = launched.app
    await launched.page.waitForSelector('.mu-container', { timeout: 15000 })
    settings = await openThemePreferences(app)
  })

  test.afterEach(async() => {
    if (app) await app.close()
  })

  test('scrolling a card under a resting pointer shows its preview', async() => {
    const card = settings.locator('.pref-theme .theme[data-theme="koi-pond"]')
    await card.scrollIntoViewIfNeeded()
    const box = await card.boundingBox()
    if (!box) throw new Error('koi-pond card has no box')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    // Park the pointer off the cards, scroll the page up, then wheel the card
    // back under the resting pointer the way a person scrolling down would.
    await settings.mouse.move(2, 200)
    await settings.evaluate(() => {
      const scroller = document.querySelector('.pref-setting') as HTMLElement
      scroller.scrollTop -= 400
    })
    await settings.waitForTimeout(300)
    await settings.mouse.move(x, y)
    for (let i = 0; i < 4; i++) {
      await settings.mouse.wheel(0, 100)
      await settings.waitForTimeout(40)
    }
    await settings.waitForTimeout(1200)
    console.log(`[hover-preview] after wheel: ${await describePreview(settings)}`)
    await expect(settings.locator(PREVIEW)).toBeVisible()
  })

  for (const id of ['dracula', 'koi-pond', 'jellyfish-drift']) {
    test(`hovering ${id} shows its preview`, async() => {
      const card = settings.locator(`.pref-theme .theme[data-theme="${id}"]`)
      await card.scrollIntoViewIfNeeded()
      await card.hover()
      await settings.waitForTimeout(800)
      console.log(`[hover-preview] ${id}: ${await describePreview(settings)}`)
      await expect(settings.locator(PREVIEW)).toBeVisible()
      await expect(settings.locator(PREVIEW)).toHaveCSS('opacity', '1')

      // Moving off the cards hides it again.
      await settings.mouse.move(2, 200)
      await expect(settings.locator(PREVIEW)).toHaveCount(0)
    })
  }
})
