import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import { launchWithMarkdown } from './helpers'

interface RecordedItem {
  label: string
  submenu?: string[]
}

type PreferencesStore = {
  deskBuddyName: string
  deskBuddyColor: string
  deskBuddyVisible: boolean
  deskBuddyCharacter: string
  deskBuddyPixelStyle: boolean
}

declare global {
  interface Window {
    __preferencesStore?: () => PreferencesStore
  }
}

/** Replaces native menu popups with a recorder so menus can be inspected and clicked headlessly. */
const recordMenus = async(app: ElectronApplication): Promise<void> => {
  await app.evaluate(({ Menu }) => {
    const g = globalThis as unknown as { __recordedMenus?: Electron.Menu[] }
    g.__recordedMenus = []
    Menu.prototype.popup = function(this: Electron.Menu) {
      g.__recordedMenus?.push(this)
    }
  })
}

const menuCount = async(app: ElectronApplication): Promise<number> =>
  await app.evaluate(
    () => (globalThis as unknown as { __recordedMenus?: unknown[] }).__recordedMenus?.length ?? 0
  )

const lastMenu = async(app: ElectronApplication): Promise<RecordedItem[]> =>
  await app.evaluate(() => {
    const menus = (globalThis as unknown as { __recordedMenus?: Electron.Menu[] }).__recordedMenus ?? []
    const menu = menus[menus.length - 1]
    return (menu?.items ?? []).map((item) => ({
      label: item.label,
      submenu: item.submenu?.items.map((sub) => sub.label)
    }))
  })

/** Clicks the item reached by following `labels` through the last recorded menu. */
const clickInLastMenu = async(app: ElectronApplication, labels: string[]): Promise<void> => {
  await app.evaluate((_electron, path) => {
    const menus = (globalThis as unknown as { __recordedMenus?: Electron.Menu[] }).__recordedMenus ?? []
    let items = menus[menus.length - 1]?.items ?? []
    let item: Electron.MenuItem | undefined
    for (const label of path) {
      item = items.find((candidate) => candidate.label === label)
      if (!item) throw new Error(`No menu item "${label}"`)
      items = item.submenu?.items ?? []
    }
    item?.click()
  }, labels)
}

const buddyCenter = async(page: Page): Promise<{ x: number; y: number }> => {
  const box = await page.locator('.desk-buddy-sprite').boundingBox()
  if (!box) throw new Error('buddy not visible')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test.describe.serial('Desk buddy', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeAll(async() => {
    ;({ app, page } = await launchWithMarkdown('# Notes\n\nSome text to right-click.\n'))
    await page.evaluate(() => {
      const root = document.querySelector('#app') as unknown as {
        __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, unknown> } } } }
      }
      window.__preferencesStore = () =>
        root.__vue_app__.config.globalProperties.$pinia._s.get('preferences') as PreferencesStore
    })
    await recordMenus(app)
  })

  test.afterAll(async() => {
    await app?.close()
  })

  test('appears and says hello', async() => {
    await expect(page.locator('.desk-buddy-sprite')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('.desk-buddy-speech')).toHaveText(/^(Hi!|Hello there!)$/)
  })

  test('giggles when tickled', async() => {
    const { x, y } = await buddyCenter(page)
    await page.mouse.move(x - 18, y)
    for (let i = 0; i < 12; i++) {
      await page.mouse.move(i % 2 === 0 ? x + 18 : x - 18, y, { steps: 3 })
      await page.waitForTimeout(20)
    }
    await expect(page.locator('.desk-buddy-speech')).toHaveText(
      /Hehe!|Tee-hee!|Hehehe~|Hahaha!|Ahaha, stop!|That tickles!/
    )
  })

  test('can be dragged somewhere else and stays there', async() => {
    await page.mouse.move(10, 400)
    await page.waitForTimeout(1500)
    const start = await buddyCenter(page)
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(320, 330, { steps: 15 })
    await page.waitForTimeout(150)
    await page.mouse.up()
    await page.mouse.move(10, 400)
    await page.waitForTimeout(1500)
    const end = await buddyCenter(page)
    // Dropped from the 10 px it was lifted while held.
    expect(Math.abs(end.x - 320)).toBeLessThan(30)
    expect(Math.abs(end.y - 340)).toBeLessThan(30)
  })

  test('adds a hide entry to the editor context menu', async() => {
    const before = await menuCount(app)
    await page.locator('.editor-component span.mu-paragraph-content', { hasText: 'Some text' }).click({ button: 'right' })
    await expect.poll(() => menuCount(app)).toBeGreaterThan(before)
    const items = await lastMenu(app)
    expect(items.slice(-2)).toEqual([{ label: '', submenu: undefined }, { label: 'Buddy - Desk Buddy', submenu: ['Hide Buddy'] }])
    await clickInLastMenu(app, ['Buddy - Desk Buddy', 'Hide Buddy'])
    await expect(page.locator('.desk-buddy-sprite')).toHaveCount(0, { timeout: 5000 })
  })

  test('comes back from the document-area menu', async() => {
    const before = await menuCount(app)
    // The page outside the editable text: what the native menu doesn't cover.
    await page.evaluate(() => {
      const pane = document.querySelector('.editor-pane') as HTMLElement
      const rect = pane.getBoundingClientRect()
      pane.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: rect.left + 5,
          clientY: rect.bottom - 5
        })
      )
    })
    await expect.poll(() => menuCount(app)).toBeGreaterThan(before)
    expect(await lastMenu(app)).toEqual([{ label: 'Buddy - Desk Buddy', submenu: ['Show Buddy'] }])
    await clickInLastMenu(app, ['Buddy - Desk Buddy', 'Show Buddy'])
    await expect(page.locator('.desk-buddy-sprite')).toBeVisible({ timeout: 5000 })
  })

  test('is renamed and recolored from its own context menu', async() => {
    await page.waitForTimeout(800)
    const before = await menuCount(app)
    const { x, y } = await buddyCenter(page)
    await page.mouse.click(x, y, { button: 'right' })
    await expect.poll(() => menuCount(app)).toBeGreaterThan(before)
    expect((await lastMenu(app)).map((item) => item.label)).toEqual([
      'Customize Buddy…',
      'Character',
      'Pixel style',
      '',
      'Hide Buddy'
    ])
    await clickInLastMenu(app, ['Customize Buddy…'])

    const panel = page.locator('.desk-buddy-panel')
    await expect(panel).toBeVisible()
    await panel.locator('button[aria-label="#f2a65a"]').click()
    await panel.locator('input[type="text"]').fill('Pixel')
    await panel.locator('input[type="text"]').press('Enter')
    await expect(panel).toHaveCount(0)

    await expect.poll(() => page.evaluate(() => window.__preferencesStore?.().deskBuddyName)).toBe('Pixel')
    expect(await page.evaluate(() => window.__preferencesStore?.().deskBuddyColor)).toBe('#f2a65a')
    await expect(page.locator('.desk-buddy-speech')).toHaveText('Pixel? I love it!')
    await expect(page.locator('.desk-buddy-sprite path[fill="#f2a65a"]')).toHaveCount(1)

    const menus = await menuCount(app)
    await page.locator('.editor-component span.mu-paragraph-content', { hasText: 'Some text' }).click({ button: 'right' })
    await expect.poll(() => menuCount(app)).toBeGreaterThan(menus)
    expect(await lastMenu(app)).toContainEqual({ label: 'Pixel - Desk Buddy', submenu: ['Hide Pixel'] })
  })

  test('turns into another character from its own context menu', async() => {
    await page.waitForTimeout(800)
    const before = await menuCount(app)
    const { x, y } = await buddyCenter(page)
    await page.mouse.click(x, y, { button: 'right' })
    await expect.poll(() => menuCount(app)).toBeGreaterThan(before)
    expect(await lastMenu(app)).toContainEqual({
      label: 'Character',
      submenu: ['Buddy (the original)', 'Inky the octopus', 'Pip the frog', 'Mochi the cat', 'Sprout the cactus']
    })
    await clickInLastMenu(app, ['Character', 'Inky the octopus'])

    await expect.poll(() => page.evaluate(() => window.__preferencesStore?.().deskBuddyCharacter)).toBe('inky')
    await expect(page.locator('.desk-buddy-speech')).toHaveText(/^(Ta-da! How do I look\?|New look, same me!)$/)
    // A name and color the user picked stay with the new character.
    expect(await page.evaluate(() => window.__preferencesStore?.().deskBuddyName)).toBe('Pixel')
    expect(await page.evaluate(() => window.__preferencesStore?.().deskBuddyColor)).toBe('#f2a65a')
    await expect(page.locator('.desk-buddy-sprite path[fill="#f2a65a"]')).toHaveCount(1)

    // Pixel style redraws Inky on Buddy's chunkier grid, and back.
    const viewBox = page.locator('.desk-buddy-sprite svg').first()
    await expect(viewBox).toHaveAttribute('viewBox', '0 0 32 28')
    let count = await menuCount(app)
    let spot = await buddyCenter(page)
    await page.mouse.click(spot.x, spot.y, { button: 'right' })
    await expect.poll(() => menuCount(app)).toBeGreaterThan(count)
    await clickInLastMenu(app, ['Pixel style'])
    await expect.poll(() => page.evaluate(() => window.__preferencesStore?.().deskBuddyPixelStyle)).toBe(true)
    await expect(viewBox).toHaveAttribute('viewBox', '0 0 16 14')
    count = await menuCount(app)
    spot = await buddyCenter(page)
    await page.mouse.click(spot.x, spot.y, { button: 'right' })
    await expect.poll(() => menuCount(app)).toBeGreaterThan(count)
    await clickInLastMenu(app, ['Pixel style'])
    await expect.poll(() => page.evaluate(() => window.__preferencesStore?.().deskBuddyPixelStyle)).toBe(false)
    await expect(viewBox).toHaveAttribute('viewBox', '0 0 32 28')

    // And back again.
    const menus = await menuCount(app)
    const center = await buddyCenter(page)
    await page.mouse.click(center.x, center.y, { button: 'right' })
    await expect.poll(() => menuCount(app)).toBeGreaterThan(menus)
    await clickInLastMenu(app, ['Character', 'Buddy (the original)'])
    await expect.poll(() => page.evaluate(() => window.__preferencesStore?.().deskBuddyCharacter)).toBe('buddy')
  })
})
