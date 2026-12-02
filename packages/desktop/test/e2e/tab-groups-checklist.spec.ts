import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { launchElectron, waitForEditor } from './helpers'

type EditorStore = {
  tabs: Array<{ id: string; filename: string; markdown: string }>
  tabGroups: Array<{ id: string; name: string; color: string; collapsed: boolean }>
  tabGroupOf: Record<string, string>
  currentFile: { markdown: string } | null
  CREATE_TAB_GROUP: (tabId: string) => string
  ADD_TAB_TO_GROUP: (payload: { tabId: string; groupId: string }) => void
  EXCHANGE_TABS_BY_ID: (payload: { fromId: string; toId: string | null }) => void
}

declare global {
  interface Window {
    __editorStore?: () => EditorStore
  }
}

const exposeStore = async(page: Page): Promise<void> => {
  await page.evaluate(() => {
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, unknown> } } } }
    }
    window.__editorStore = () => root.__vue_app__.config.globalProperties.$pinia._s.get('editor') as EditorStore
  })
}

const writeDocs = (names: string[], body = 'Some text.\n'): string[] => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskbuddy-groups-'))
  return names.map((name) => {
    const file = path.join(dir, `${name}.md`)
    fs.writeFileSync(file, `# ${name}\n\n${body}`)
    return file
  })
}

/** Visible strip as text: chips as [name], tabs by filename. */
const strip = async(page: Page): Promise<string[]> =>
  await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('.tabs-container > li'))
      .filter((li) => getComputedStyle(li).display !== 'none')
      .map((li) => (li.classList.contains('tab-group-chip') ? `[${li.innerText.split('\n')[0].trim()}]` : li.innerText.trim()))
  )

const tabLocator = (page: Page, filename: string) =>
  page.locator('.tabs-container > li:not(.tab-group-chip)', { hasText: filename })

/** Drag a tab with real pointer moves so dragula sees a deliberate drag. */
const dragTab = async(page: Page, from: string, onto: string, side: 'left' | 'right'): Promise<void> => {
  const source = await tabLocator(page, from).boundingBox()
  const target = await tabLocator(page, onto).boundingBox()
  if (!source || !target) throw new Error('tab not found')
  const y = source.y + source.height / 2
  await page.mouse.move(source.x + source.width / 2, y)
  await page.mouse.down()
  const x = side === 'left' ? target.x + 4 : target.x + target.width - 4
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(source.x + source.width / 2 + ((x - source.x - source.width / 2) * step) / 12, y)
  }
  await page.mouse.up()
}

test.describe('tab groups', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeEach(async() => {
    const files = writeDocs(['outline', 'chapter-1', 'chapter-2', 'notes'])
    ;({ app, page } = await launchElectron(files, { preferences: { followSystemTheme: false } }))
    await waitForEditor(page)
    await expect.poll(async() => (await strip(page)).length).toBe(4)
    await exposeStore(page)
    await page.evaluate(() => {
      const store = window.__editorStore?.()
      if (!store) return
      const id = (name: string): string => store.tabs.find((tab) => tab.filename === `${name}.md`)?.id ?? ''
      // Files passed on the command line load in parallel, so their tab order
      // depends on which finishes first; pin it before asserting on it.
      for (const name of ['outline', 'chapter-1', 'chapter-2', 'notes']) {
        store.EXCHANGE_TABS_BY_ID({ fromId: id(name), toId: null })
      }
      const group = store.CREATE_TAB_GROUP(id('chapter-1'))
      store.ADD_TAB_TO_GROUP({ tabId: id('chapter-2'), groupId: group })
    })
  })

  test.afterEach(async() => {
    await app?.close()
  })

  test('shows a chip before the group and edits its name and color from the chip', async() => {
    await expect.poll(async() => await strip(page)).toEqual(['outline.md', '[]', 'chapter-1.md', 'chapter-2.md', 'notes.md'])

    await page.locator('.tab-group-chip').click({ button: 'right' })
    await page.fill('[data-testid=tab-group-name]', 'Chapters')
    await page.click('[data-testid=tab-group-editor] [aria-label="Green"]')
    await page.keyboard.press('Escape')

    await expect(page.locator('[data-testid=tab-group-editor]')).toHaveCount(0)
    await expect.poll(async() => await strip(page)).toEqual(['outline.md', '[Chapters]', 'chapter-1.md', 'chapter-2.md', 'notes.md'])
    const group = await page.evaluate(() => window.__editorStore?.().tabGroups[0])
    expect(group).toMatchObject({ name: 'Chapters', color: 'green' })
  })

  test('collapses and expands the group by clicking its chip', async() => {
    await tabLocator(page, 'outline.md').click()
    await page.locator('.tab-group-chip').click()
    // A collapsed chip shows how many tabs it holds.
    await expect.poll(async() => await strip(page)).toEqual(['outline.md', '[2]', 'notes.md'])

    await page.locator('.tab-group-chip').click()
    await expect.poll(async() => await strip(page)).toEqual(['outline.md', '[]', 'chapter-1.md', 'chapter-2.md', 'notes.md'])
  })

  test('dragging a tab between grouped tabs joins the group, dragging it away leaves', async() => {
    await dragTab(page, 'notes.md', 'chapter-2.md', 'left')
    await expect.poll(async() => await strip(page)).toEqual(['outline.md', '[]', 'chapter-1.md', 'notes.md', 'chapter-2.md'])
    const joined = await page.evaluate(() => {
      const store = window.__editorStore?.()
      const notes = store?.tabs.find((tab) => tab.filename === 'notes.md')
      return notes ? store?.tabGroupOf[notes.id] : undefined
    })
    expect(joined).toBeTruthy()

    await dragTab(page, 'notes.md', 'outline.md', 'left')
    await expect.poll(async() => await strip(page)).toEqual(['notes.md', 'outline.md', '[]', 'chapter-1.md', 'chapter-2.md'])
  })
})

test.describe('checklist sections', () => {
  test('shows progress over every item and moves a checked item under Completed', async() => {
    const [file] = writeDocs(['garden'], '- [ ] Buy soil\n- [x] Water ferns\n- [ ] Repot\n  - [ ] Find pot\n  - [x] Clear shelf\n')
    const { app, page } = await launchElectron([file], { preferences: { followSystemTheme: false } })
    try {
      await waitForEditor(page)
      await exposeStore(page)
      const section = page.locator('.mu-task-list[data-checklist-progress]')
      await expect(section).toHaveAttribute('data-checklist-progress', '2 of 5 done · 40%')
      await expect(page.locator('[data-checklist-first-done]')).toHaveCount(0)

      await page.locator('li.mu-task-list-item', { hasText: 'Buy soil' }).locator('> .mu-task-list-checkbox').click()

      await expect(section).toHaveAttribute('data-checklist-progress', '3 of 5 done · 60%')
      await expect(page.locator('li[data-checklist-first-done]')).toContainText('Buy soil')
      await expect
        .poll(async() => await page.evaluate(() => window.__editorStore?.().currentFile?.markdown))
        .toContain('- [ ] Repot\n  - [ ] Find pot\n  - [x] Clear shelf\n- [x] Buy soil\n- [x] Water ferns')
    } finally {
      await app.close()
    }
  })
})
