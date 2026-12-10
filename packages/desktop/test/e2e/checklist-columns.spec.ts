import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import {
  getMarkdownContent,
  launchWithMarkdown,
  sendIpcToRenderer,
  setSourceMarkdown
} from './helpers'

// Checklists that sit directly next to each other are drawn side by side as
// the columns of one section; the context menu adds a column or splits a
// section back up. Electron's native menu can't be clicked from a test, so the
// right-click goes to the editor and the menu's command is sent the way the
// menu sends it.

const LISTS = '.editor-component .mu-task-list'

const rightClickList = async(page: Page, index: number): Promise<void> => {
  await page.evaluate((i) => {
    const item = document.querySelectorAll('.editor-component .mu-task-list')[i]?.querySelector('li .mu-content')
    item?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }))
  }, index)
}

const boxes = (page: Page) =>
  page.$$eval(LISTS, (lists) =>
    lists.map((list) => {
      const { left, top, width } = list.getBoundingClientRect()
      return { left, top, width, columns: list.getAttribute('data-checklist-columns') }
    })
  )

test.describe('Checklist columns', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeAll(async() => {
    const launched = await launchWithMarkdown('- [ ] a\n- [ ] b\n')
    app = launched.app
    page = launched.page
  })

  test.afterAll(async() => {
    if (app) await app.close()
  })

  test('adds a column beside a checklist and types into it', async() => {
    await setSourceMarkdown(page, app, '- [ ] a\n- [ ] b\n')
    await rightClickList(page, 0)
    await sendIpcToRenderer(app, 'mt::cm-checklist-columns', 'add')

    await expect.poll(async() => (await boxes(page)).map((box) => box.columns)).toEqual(['2', '2'])
    const [first, second] = await boxes(page)
    expect(second.top).toBe(first.top)
    expect(second.left).toBeGreaterThan(first.left + first.width - 1)

    await page.keyboard.type('new column')
    expect(await getMarkdownContent(page, app)).toBe('- [ ] a\n- [ ] b\n* [ ] new column\n')
  })

  test('reads adjacent checklists in a file as columns', async() => {
    await setSourceMarkdown(page, app, '- [ ] a\n* [ ] b\n+ [ ] c\n\ntext\n\n- [ ] d\n')
    await expect.poll(async() => (await boxes(page)).map((box) => box.columns)).toEqual(['3', '3', '3', null])
  })

  test('breaks a section back out into single checklists', async() => {
    await setSourceMarkdown(page, app, '- [ ] a\n* [ ] b\n- [ ] c\n')
    await rightClickList(page, 1)
    await sendIpcToRenderer(app, 'mt::cm-checklist-columns', 'breakOut')
    // The middle column moves below; the outer two stay together.
    await expect.poll(async() => (await boxes(page)).map((box) => box.columns)).toEqual(['2', '2', null])
    expect(await getMarkdownContent(page, app)).toBe('- [ ] a\n* [ ] c\n\n---\n\n* [ ] b\n')

    await rightClickList(page, 0)
    await sendIpcToRenderer(app, 'mt::cm-checklist-columns', 'breakOutAll')
    await expect.poll(async() => (await boxes(page)).map((box) => box.columns)).toEqual([null, null, null])
    expect(await getMarkdownContent(page, app)).toBe('- [ ] a\n\n---\n\n* [ ] c\n\n---\n\n* [ ] b\n')
  })
})
