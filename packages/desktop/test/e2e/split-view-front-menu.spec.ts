import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import {
  clickMenuById,
  expectNoRendererErrors,
  launchWithMarkdown,
  sendIpcToRenderer,
  waitForMenuReady
} from './helpers'

// Frank's report: in split view the paragraph side menu (Turn Into headings,
// lists, table…, Duplicate, New Paragraph, Delete) sometimes got cut off and
// did not show fully in the window. The menu is centred under the paragraph
// handle; in the left pane with the sidebar closed that handle sits ~40px from
// the window edge, so half of the 230px menu hung off-screen on the left.
// Both panes' editors also used to put a handle on the same line, so the
// click could land on the other pane's handle.

const runStore = (page: Page, action: string, args: unknown[] = []) =>
  page.evaluate(
    ({ action, args }) => {
      const root = document.querySelector('#app') as Element & {
        __vue_app__: {
          config: { globalProperties: { $pinia: { _s: Map<string, Record<string, unknown>> } } }
        }
      }
      const store = root.__vue_app__.config.globalProperties.$pinia._s.get('editor')!
      return (store[action] as (...args: unknown[]) => unknown)(...args)
    },
    { action, args }
  )

// Each pane runs its own editor, so there is one handle and one menu per pane:
// read the one that is showing.
const shownIndex = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll((els) =>
      els.findIndex((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && Number.parseFloat((el as HTMLElement).style.opacity || '0') > 0
      })
    )

const shownCount = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll(
      (els) =>
        els.filter((el) => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && Number.parseFloat((el as HTMLElement).style.opacity || '0') > 0
        }).length
    )

const shownMenuBox = (page: Page) =>
  page.evaluate(() => {
    const wrappers = [...document.querySelectorAll('.mu-front-menu')].map((el) => el.parentElement!)
    const shown = wrappers.find((el) => Number.parseFloat(el.style.opacity || '0') === 1)
    if (!shown) return null
    const r = shown.getBoundingClientRect()
    return {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight
    }
  })

test.describe('split view paragraph front menu', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeEach(async() => {
    const launched = await launchWithMarkdown('alpha text\n', { suppressErrorDialog: true })
    app = launched.app
    page = launched.page
    await waitForMenuReady(app)
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].setSize(1000, 700)
    })
    await sendIpcToRenderer(app, 'mt::new-untitled-tab', true, 'beta text\n')
    await expect(page.locator('.tabs-container > li')).toHaveCount(2)
  })

  test.afterEach(async() => {
    if (app) {
      await expectNoRendererErrors(app)
      await app.close()
    }
  })

  test('the menu opened from the left pane shows fully inside the window', async() => {
    if (await page.locator('.side-bar').isVisible()) {
      await clickMenuById(app, 'sideBarMenuItem')
      await expect(page.locator('.side-bar')).toBeHidden()
    }
    const ids = await page
      .locator('.tabs-container > li')
      .evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute('data-id') ?? ''))
    await runStore(page, 'START_SPLIT_VIEW', [{ tabId: ids[0], otherTabId: ids[1], direction: 'vertical' }])
    const panes = page.locator('.editor-pane')
    await expect(panes).toHaveCount(2)

    const para = panes.nth(0).locator('.mu-paragraph-content').first()
    await expect(para).toContainText('alpha text')
    const box = await para.boundingBox()
    if (!box) throw new Error('left pane paragraph has no box')
    await page.mouse.move(box.x + 10, box.y + box.height / 2)
    await page.waitForTimeout(50)
    await page.mouse.move(box.x + 12, box.y + box.height / 2)

    await expect.poll(() => shownIndex(page, '.mu-front-button-wrapper'), { timeout: 5000 }).toBeGreaterThan(-1)
    // Only the left pane's editor puts a handle on its line; the right pane's
    // used to stack its own handle on top and catch the click.
    expect(await shownCount(page, '.mu-front-button-wrapper')).toBe(1)
    const handleIndex = await shownIndex(page, '.mu-front-button-wrapper')
    const handle = page.locator('.mu-front-button-wrapper').nth(handleIndex)
    const handleBox = await handle.boundingBox()
    await handle.locator('.mu-front-button').click()

    await expect.poll(() => shownMenuBox(page), { timeout: 5000 }).not.toBeNull()
    const first = (await shownMenuBox(page))!
    // Precondition: centred under the handle, the menu would cross x = 0.
    expect(handleBox!.x + handleBox!.width / 2).toBeLessThan(first.width / 2)

    await expect
      .poll(
        async() => {
          const b = await shownMenuBox(page)
          return (
            !!b &&
            b.height > 100 &&
            b.left >= 0 &&
            b.top >= 0 &&
            b.right <= b.innerWidth &&
            b.bottom <= b.innerHeight
          )
        },
        { timeout: 5000 }
      )
      .toBe(true)
  })
})
