import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { launchElectron, waitForEditor } from './helpers'

type PreferencesStore = { SET_SINGLE_PREFERENCE: (payload: { type: string; value: unknown }) => void }

const ITEMS = ['Coffee', 'Inbox zero', 'Stand-up', 'Plan sprint', 'Write intro', 'Review PR', 'Fix login bug']

const speech = (page: Page) => page.locator('.desk-buddy-speech')
const tab = (page: Page, name: string) => page.locator('.tabs-container > li', { hasText: name })
const unchecked = (page: Page) => page.locator('.mu-task-list-checkbox:not(.mu-checkbox-checked)')

/** Moves the pointer out of the way so it can't nudge the buddy while it performs. */
const parkPointer = async(page: Page): Promise<void> => {
  await page.mouse.move(5, 500)
}

test.describe.serial('Desk buddy reacting to the app', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeAll(async() => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskbuddy-reactions-'))
    const todo = path.join(dir, 'todo.md')
    fs.writeFileSync(todo, '# Today\n\n' + ITEMS.map((text, i) => `- [${i < 2 ? 'x' : ' '}] ${text}`).join('\n') + '\n')
    const notes = path.join(dir, 'notes.md')
    fs.writeFileSync(notes, '# Meeting notes\n\nWe talked about the roadmap.\n')
    ;({ app, page } = await launchElectron([notes, todo]))
    await waitForEditor(page)
    await expect(page.locator('.desk-buddy-sprite')).toBeVisible({ timeout: 10000 })
    // Tabs restored right after the buddy appears pass without comment.
    await page.waitForTimeout(3000)
  })

  test.afterAll(async() => {
    await app?.close()
  })

  test('comments on switching files, then points out the checklist on screen', async() => {
    const target = (await tab(page, 'todo.md').getAttribute('class'))?.includes('active') ? 'notes.md' : 'todo.md'
    await tab(page, target).click()
    await parkPointer(page)
    await expect(speech(page)).toContainText(target)
    if (target === 'notes.md') {
      // Glance at the heading there, then come back to the list.
      await expect(speech(page)).toContainText('Meeting notes', { timeout: 5000 })
      await page.waitForTimeout(1500)
      await tab(page, 'todo.md').click()
      await parkPointer(page)
      await expect(speech(page)).toContainText('todo.md')
    }
    await expect(speech(page)).toContainText(/7 items, 2 done|2 of 7 done|5 things left/, { timeout: 5000 })
    await expect(page.locator('.desk-buddy-highlight.on')).toBeVisible()
  })

  test('reacts to checking an item off', async() => {
    await page.waitForTimeout(2500)
    await unchecked(page).first().click()
    await parkPointer(page)
    await expect(speech(page)).toContainText(
      /done!|to go|of 7 done|bites the dust|Boom|Halfway|halfway/,
      { timeout: 4000 }
    )
    await expect(page.locator('.desk-buddy-highlight.on')).toBeVisible()
  })

  test('reacts to unchecking an item', async() => {
    await page.waitForTimeout(2500)
    await page.locator('.mu-task-list-checkbox.mu-checkbox-checked').first().click()
    await parkPointer(page)
    await expect(speech(page)).toContainText(
      /Back on the list|Plot twist|Un-done|Back to \d of 7|next time/,
      { timeout: 4000 }
    )
  })

  test('throws a party when the list is finished', async() => {
    await page.waitForTimeout(2500)
    while ((await unchecked(page).count()) > 0) {
      await unchecked(page).first().click()
      await page.waitForTimeout(300)
    }
    await parkPointer(page)
    await expect(speech(page)).toContainText(/All 7 done|ALL DONE|Every single one/, { timeout: 4000 })
    // The party hat is drawn in its own color.
    await expect(page.locator('.desk-buddy-sprite path[fill="#ff6b8a"]')).toHaveCount(1, { timeout: 3000 })
  })

  test('keeps quiet when reactions are turned off', async() => {
    await page.evaluate(() => {
      const root = document.querySelector('#app') as unknown as {
        __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, unknown> } } } }
      }
      const prefs = root.__vue_app__.config.globalProperties.$pinia._s.get('preferences') as PreferencesStore
      prefs.SET_SINGLE_PREFERENCE({ type: 'deskBuddyCommentary', value: false })
    })
    await page.waitForTimeout(6000)
    await tab(page, 'notes.md').click()
    await parkPointer(page)
    await page.waitForTimeout(2500)
    await expect(speech(page)).toHaveCount(0)
  })
})
