import { expect, test } from '@playwright/test'
import * as fs from 'node:fs'
import * as path from 'node:path'
import type { ElectronApplication, Page } from 'playwright'
import {
  clickMenuById,
  enterSourceMode,
  exitSourceMode,
  getMarkdownContent,
  launchWithMarkdown,
  setSourceMarkdown
} from './helpers'

// The default preferences ship one style, "Notification green", in slot 1.
const SPAN = '<span class="textstyle-notification-green">'
const LINE = `Call the ${SPAN}plumber</span> now\n`

// `{g}` / `{/}` stand for the style's tags in the expected Markdown.
const markdown = async(page: Page, app: ElectronApplication): Promise<string> =>
  (await getMarkdownContent(page, app)).replaceAll(SPAN, '{g}').replaceAll('</span>', '{/}')

// App shortcuts are matched in the main process on `before-input-event`, which
// page.keyboard's synthetic events never reach; native input events do.
const pressStyleShortcut = (app: ElectronApplication, slot: number) =>
  app.evaluate(({ BrowserWindow }, keyCode) => {
    const modifiers: Array<'alt' | 'meta'> = process.platform === 'darwin' ? ['meta', 'alt'] : ['alt']
    const { webContents } = BrowserWindow.getAllWindows()[0]
    webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
    webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
  }, String(slot))

const caretAtEnd = async(page: Page): Promise<void> => {
  const box = await page.locator('span.mu-paragraph-content').first().boundingBox()
  if (!box) throw new Error('paragraph not rendered')
  await page.mouse.click(box.x + box.width - 2, box.y + box.height / 2)
  await page.keyboard.press('End')
}

const press = async(page: Page, key: string, times: number): Promise<void> => {
  for (let i = 0; i < times; i++) await page.keyboard.press(key)
}

test.describe('Named text styles', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeAll(async() => {
    const launched = await launchWithMarkdown('Call the plumber\n')
    app = launched.app
    page = launched.page
  })

  test.afterAll(async() => {
    if (app) await app.close()
  })

  test('the shortcut styles the selected words', async() => {
    await caretAtEnd(page)
    await press(page, 'Shift+ArrowLeft', 'plumber'.length)
    await pressStyleShortcut(app, 1)

    await expect.poll(() => markdown(page, app)).toBe('Call the {g}plumber{/}\n')
    const styled = page.locator('.editor-component span.mu-raw-html.textstyle-notification-green')
    await expect(styled).toHaveText('plumber')
    await expect(styled).toHaveCSS('color', 'rgb(46, 157, 79)')
    await expect(styled).toHaveCSS('font-weight', '700')
  })

  test('the same shortcut on styled words takes the style off', async() => {
    await caretAtEnd(page)
    // One press steps inside the span, then seven select the word.
    await press(page, 'Shift+ArrowLeft', 1 + 'plumber'.length)
    await pressStyleShortcut(app, 1)
    await expect.poll(() => markdown(page, app)).toBe('Call the plumber\n')
  })

  test('with no selection it styles what is typed until toggled off', async() => {
    await setSourceMarkdown(page, app, 'Task: \n')
    await caretAtEnd(page)
    await clickMenuById(app, 'textStyle1MenuItem')
    await expect(page.locator('.editor-component span.mu-raw-html.textstyle-notification-green')).toBeAttached()
    await expect(page.locator('.editor-component')).toHaveAttribute('data-text-style-caret', 'notification-green')
    await page.keyboard.type('waiting on parts')
    await clickMenuById(app, 'textStyle1MenuItem')
    await expect(page.locator('.editor-component')).not.toHaveAttribute('data-text-style-caret', /./)
    await page.keyboard.type(' then fit')

    // A plain space after the span, not U+00A0.
    await expect.poll(() => markdown(page, app)).toBe('Task: {g}waiting on parts{/} then fit\n')
  })

  test('arrow keys stop once at each edge of a span, never inside its tags', async() => {
    const typeAfterLefts = async(lefts: number): Promise<string> => {
      await setSourceMarkdown(page, app, LINE)
      await caretAtEnd(page)
      await press(page, 'ArrowLeft', lefts)
      await page.keyboard.type('X')
      return markdown(page, app)
    }
    expect(await typeAfterLefts(' now'.length)).toBe('Call the {g}plumber{/}X now\n')
    expect(await typeAfterLefts(' now'.length + 1)).toBe('Call the {g}plumberX{/} now\n')
    expect(await typeAfterLefts(' now'.length + 2)).toBe('Call the {g}plumbeXr{/} now\n')
  })

  test('Backspace and Delete next to a span remove letters, not tags', async() => {
    await setSourceMarkdown(page, app, LINE)
    await caretAtEnd(page)
    await press(page, 'ArrowLeft', ' now'.length)
    await page.keyboard.press('Backspace')
    await expect.poll(() => markdown(page, app)).toBe('Call the {g}plumbe{/} now\n')

    await page.keyboard.press('Home')
    await press(page, 'ArrowRight', 'Call the '.length)
    await page.keyboard.press('Delete')
    await expect.poll(() => markdown(page, app)).toBe('Call the {g}lumbe{/} now\n')
  })

  test('Enter inside a span leaves a whole span on each line', async() => {
    await setSourceMarkdown(page, app, LINE)
    await caretAtEnd(page)
    await press(page, 'ArrowLeft', ' now'.length + 1 + 'er'.length)
    await page.keyboard.press('Enter')
    await expect.poll(() => markdown(page, app)).toBe('Call the {g}plumb{/}\n\n{g}er{/} now\n')
  })

  test('replacing a selection that cuts a span keeps its tags paired', async() => {
    await setSourceMarkdown(page, app, LINE)
    await caretAtEnd(page)
    await press(page, 'Shift+ArrowLeft', ' now'.length + 1 + 'er'.length)
    await page.keyboard.type('Y')
    await expect.poll(() => markdown(page, app)).toBe('Call the {g}plumbY{/}\n')
  })

  test('in source mode the shortcut wraps the selected Markdown', async() => {
    await setSourceMarkdown(page, app, 'Call the plumber\n')
    await enterSourceMode(page, app)
    await page.evaluate(() => {
      const cm = (document.querySelector('.source-code .CodeMirror') as Element & {
        CodeMirror: { setSelection(a: object, b: object): void; focus(): void }
      }).CodeMirror
      cm.focus()
      cm.setSelection({ line: 0, ch: 9 }, { line: 0, ch: 16 })
    })
    await pressStyleShortcut(app, 1)
    await expect
      .poll(() =>
        page.evaluate(() =>
          (document.querySelector('.source-code .CodeMirror') as Element & {
            CodeMirror: { getValue(): string }
          }).CodeMirror.getValue()
        )
      )
      .toBe(`Call the ${SPAN}plumber</span>\n`)
    await exitSourceMode(page, app)
  })
})

test.describe('Text Styles preferences', () => {
  test('a style added in Preferences is saved, listed in the menu and gets the next shortcut', async() => {
    const { app, page } = await launchWithMarkdown('Waiting on the quote\n')
    try {
      // "Edit Text Styles..." opens Settings this way.
      const settingsOpened = app.waitForEvent('window')
      await app.evaluate(({ ipcMain }) => {
        ipcMain.emit('app-create-settings-window', 'text-styles')
      })
      const settings = await settingsOpened
      await settings.waitForSelector('.pref-text-styles')

      await settings.fill('.add-style input', 'Waiting on')
      await settings.click('.add-style button')
      const card = settings.locator('[data-style-id="waiting-on"]')
      await expect(card.locator('.shortcut')).toHaveText(
        process.platform === 'darwin' ? 'Command+Option+2' : 'Alt+2'
      )
      await expect(settings.locator('.add-style input')).toHaveValue('')

      const userData = await app.evaluate(({ app }) => app.getPath('userData'))
      await expect
        .poll(() => {
          const stored = JSON.parse(fs.readFileSync(path.join(userData, 'preferences.json'), 'utf8'))
          return stored.textStyles?.map((style: { id: string }) => style.id)
        })
        .toEqual(['notification-green', 'waiting-on'])
      await settings.close()
      await caretAtEnd(page)
      // The editor's menu becomes the application menu again once it is active.
      await expect
        .poll(() =>
          app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('textStyle2MenuItem')?.label)
        )
        .toBe('Waiting on')
      await press(page, 'Shift+ArrowLeft', 'the quote'.length)
      await pressStyleShortcut(app, 2)
      await expect
        .poll(() => getMarkdownContent(page, app))
        .toBe('Waiting on <span class="textstyle-waiting-on">the quote</span>\n')
    } finally {
      await app.close()
    }
  })
})
