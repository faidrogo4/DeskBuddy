import { expect, test } from '@playwright/test'
import * as fs from 'node:fs'
import * as path from 'node:path'
import type { CDPSession, ElectronApplication, Page } from 'playwright'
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

  // Selects `er</span> now` in LINE: from inside the span to the end of the line.
  const selectSpanTail = async(): Promise<void> => {
    await setSourceMarkdown(page, app, LINE)
    await caretAtEnd(page)
    await press(page, 'Shift+ArrowLeft', ' now'.length + 1 + 'er'.length)
  }

  // Selects `Call the <span …>pl`: from plain text into the span.
  const selectSpanHead = async(): Promise<void> => {
    await setSourceMarkdown(page, app, LINE)
    await caretAtEnd(page)
    await press(page, 'ArrowLeft', ' now'.length + 1 + 'umber'.length)
    await page.keyboard.press('Shift+Home')
  }

  const webContents = (action: 'cut' | 'paste') =>
    app.evaluate(({ BrowserWindow }, name) => {
      BrowserWindow.getAllWindows()[0].webContents[name]()
    }, action)

  test('cutting a selection that cuts a span keeps its tags paired', async() => {
    await selectSpanTail()
    await webContents('cut')
    await expect.poll(() => markdown(page, app)).toBe('Call the {g}plumb{/}\n')
    // The clipboard gets the cut text with its style, in a whole span.
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(`${SPAN}er</span> now`)
  })

  test('cutting from plain text into a span keeps its tags paired', async() => {
    await selectSpanHead()
    await webContents('cut')
    await expect.poll(() => markdown(page, app)).toBe('{g}umber{/} now\n')
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(`Call the ${SPAN}pl</span>`)
  })

  test('copying part of a span copies it as a whole span', async() => {
    await selectSpanHead()
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.copy())
    await expect
      .poll(() => app.evaluate(({ clipboard }) => clipboard.readText()))
      .toBe(`Call the ${SPAN}pl</span>`)
    expect(await markdown(page, app)).toBe('Call the {g}plumber{/} now\n')
  })

  test('pasting over a selection that cuts a span keeps its tags paired', async() => {
    await selectSpanTail()
    await app.evaluate(({ clipboard }) => clipboard.writeText('ing'))
    await webContents('paste')
    await expect.poll(() => markdown(page, app)).toBe('Call the {g}plumbing{/}\n')
  })

  test('pasting several lines inside a span leaves a whole span on each line', async() => {
    await selectSpanTail()
    await app.evaluate(({ clipboard }) => clipboard.writeText('ing\n\nthe sink'))
    await webContents('paste')
    await expect.poll(() => markdown(page, app)).not.toBe(LINE.replaceAll(SPAN, '{g}').replaceAll('</span>', '{/}'))
    const result = await markdown(page, app)
    for (const paragraph of result.trim().split(/\n\n+/)) {
      expect(paragraph.split('{g}').length, paragraph).toBe(paragraph.split('{/}').length)
    }
    expect(result.replaceAll('{g}', '').replaceAll('{/}', '')).toBe('Call the plumbing\n\nthe sink\n')
  })

  test('IME composition over a selection that cuts a span keeps its tags paired', async() => {
    await selectSpanTail()
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.imeSetComposition', { text: 'い', selectionStart: 1, selectionEnd: 1 })
    await cdp.send('Input.imeSetComposition', { text: 'いん', selectionStart: 2, selectionEnd: 2 })
    await cdp.send('Input.insertText', { text: 'ing' })
    await expect.poll(() => markdown(page, app)).toBe('Call the {g}plumbing{/}\n')
  })

  // Starts an IME composition of `い` at the caret, the way a real IME does:
  // a `Process` keydown, then the composition.
  const startComposing = async(): Promise<CDPSession> => {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key: 'Process',
      code: 'KeyI',
      windowsVirtualKeyCode: 229,
      nativeVirtualKeyCode: 229
    })
    await cdp.send('Input.imeSetComposition', { text: 'い', selectionStart: 1, selectionEnd: 1 })
    return cdp
  }

  // How the `い` being composed is drawn: its width and colour.
  const composing = (): Promise<{ width: number; color: string } | null> =>
    page.evaluate(() => {
      const editor = document.querySelector('.editor-component')
      if (!editor) return null
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode as Text
        const at = node.data.indexOf('い')
        if (at === -1) continue
        const range = document.createRange()
        range.setStart(node, at)
        range.setEnd(node, at + 1)
        const drawnIn = node.parentElement
        if (!drawnIn) return null
        return { width: range.getBoundingClientRect().width, color: getComputedStyle(drawnIn).color }
      }
      return null
    })

  const GREEN = 'rgb(46, 157, 79)'

  // The tags are zero-size text, and Chromium composes into the text before the
  // caret, so next to a span a composition used to stay invisible until committed.
  test('an IME composition next to a span shows while it is typed', async() => {
    const composeAt = async(md: string, place: () => Promise<void>, expected: string, green: boolean) => {
      await setSourceMarkdown(page, app, md)
      await place()
      const cdp = await startComposing()
      const drawn = await composing()
      expect(drawn?.width, `composing in ${expected}`).toBeGreaterThan(0)
      if (green) expect(drawn?.color).toBe(GREEN)
      else expect(drawn?.color).not.toBe(GREEN)
      await cdp.send('Input.insertText', { text: 'Z' })
      await expect.poll(() => markdown(page, app)).toBe(expected)
      // The caret stays behind what was committed.
      await page.keyboard.type('x')
      await expect.poll(() => markdown(page, app)).toBe(expected.replace('Z', 'Zx'))
      await cdp.detach()
    }

    // Right after the span, with text after it and at the end of the line.
    await composeAt(LINE, async() => {
      await caretAtEnd(page)
      await press(page, 'ArrowLeft', ' now'.length)
    }, 'Call the {g}plumber{/}Z now\n', false)
    await composeAt(`Call the ${SPAN}plumber</span>\n`, () => caretAtEnd(page), 'Call the {g}plumber{/}Z\n', false)
    // At the start of the span's text, which is styled.
    await composeAt(LINE, async() => {
      await caretAtEnd(page)
      await page.keyboard.press('Home')
      await press(page, 'ArrowRight', 'Call the '.length + 1)
    }, 'Call the {g}Zplumber{/} now\n', true)
    // Ahead of a span that starts the line.
    await composeAt(`${SPAN}plumber</span> now\n`, async() => {
      await caretAtEnd(page)
      await page.keyboard.press('Home')
    }, 'Z{g}plumber{/} now\n', false)
  })

  test('a cancelled IME composition next to a span leaves the line as it was', async() => {
    await setSourceMarkdown(page, app, LINE)
    await caretAtEnd(page)
    await press(page, 'ArrowLeft', ' now'.length)
    const cdp = await startComposing()
    await cdp.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 })
    await page.keyboard.type('X')
    await expect.poll(() => markdown(page, app)).toBe('Call the {g}plumber{/}X now\n')
    expect(await getMarkdownContent(page, app)).not.toContain('\u200B')
    await cdp.detach()
  })

  const TWO_LINES = `First ${SPAN}plumber</span> here\n\nSecond ${SPAN}sink</span> there\n`

  // Selects from inside `plumber` (after `plumb`) to `to` raw characters into
  // the second paragraph, through the editor so both paragraphs are tracked.
  const selectAcrossParagraphs = async(to: number): Promise<void> => {
    await setSourceMarkdown(page, app, TWO_LINES)
    await caretAtEnd(page)
    await page.evaluate(
      ({ from, to }) => {
        type Block = {
          muya: { setCursor(cursor: object): void }
        }
        const [first, second] = [...document.querySelectorAll('span.mu-paragraph-content')].map(
          (el) => (el as unknown as { __MUYA_BLOCK__: Block }).__MUYA_BLOCK__
        )
        first.muya.setCursor({
          anchor: { offset: from },
          focus: { offset: to },
          anchorBlock: first,
          focusBlock: second
        })
      },
      { from: 'First '.length + SPAN.length + 'plumb'.length, to }
    )
  }
  // Inside `sink`, after `si`; and in the plain text after the span.
  const INSIDE_SINK = 'Second '.length + SPAN.length + 'si'.length
  const IN_THERE = 'Second '.length + SPAN.length + 'sink</span> th'.length

  test('cutting across paragraphs from inside a span keeps its tags paired', async() => {
    await selectAcrossParagraphs(IN_THERE)
    await webContents('cut')
    await expect.poll(() => markdown(page, app)).toBe('First {g}plumb{/}ere\n')
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(
      `${SPAN}er</span> here\n\nSecond ${SPAN}sink</span> th\n`
    )
  })

  test('pasting across paragraphs from one span into another keeps both whole', async() => {
    await selectAcrossParagraphs(INSIDE_SINK)
    await app.evaluate(({ clipboard }) => clipboard.writeText('XY'))
    await webContents('paste')
    // The paste lands between the two halves, unstyled, rather than inside either.
    await expect.poll(() => markdown(page, app)).toBe('First {g}plumb{/}XY{g}nk{/} there\n')
  })

  test('typing and Backspace across paragraphs keep tags paired', async() => {
    await selectAcrossParagraphs(IN_THERE)
    await page.keyboard.type('Z')
    await expect.poll(() => markdown(page, app)).toBe('First {g}plumb{/}Zere\n')

    await selectAcrossParagraphs(IN_THERE)
    await page.keyboard.press('Backspace')
    await expect.poll(() => markdown(page, app)).toBe('First {g}plumb{/}ere\n')

    await selectAcrossParagraphs(INSIDE_SINK)
    await page.keyboard.press('Delete')
    await expect.poll(() => markdown(page, app)).toBe('First {g}plumb{/}{g}nk{/} there\n')
  })

  test('Enter across paragraphs leaves whole spans on both lines', async() => {
    await selectAcrossParagraphs(INSIDE_SINK)
    await page.keyboard.press('Enter')
    await expect.poll(() => markdown(page, app)).toBe('First {g}plumb{/}\n\n{g}nk{/} there\n')
  })

  test('IME composition across paragraphs keeps tags paired', async() => {
    await selectAcrossParagraphs(IN_THERE)
    const cdp = await page.context().newCDPSession(page)
    // A real IME sends a `Process` keydown (keyCode 229) before composing, and
    // that is where the cross-block cut happens. `imeSetComposition` alone
    // skips it, and cutting inside `compositionstart` instead can strand the
    // composed text in a replaced node (seen once on CI).
    await cdp.send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key: 'Process',
      code: 'KeyI',
      windowsVirtualKeyCode: 229,
      nativeVirtualKeyCode: 229
    })
    await cdp.send('Input.imeSetComposition', { text: 'い', selectionStart: 1, selectionEnd: 1 })
    await cdp.send('Input.insertText', { text: 'Z' })
    await expect.poll(() => markdown(page, app)).toBe('First {g}plumb{/}Zere\n')
  })

  test('copying across paragraphs copies whole spans', async() => {
    await selectAcrossParagraphs(INSIDE_SINK)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.copy())
    await expect
      .poll(() => app.evaluate(({ clipboard }) => clipboard.readText()))
      .toBe(`${SPAN}er</span> here\n\nSecond ${SPAN}si</span>\n`)
    expect(await markdown(page, app)).toBe(TWO_LINES.replaceAll(SPAN, '{g}').replaceAll('</span>', '{/}'))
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
