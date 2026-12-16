import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import {
  enterSourceMode,
  exitSourceMode,
  expectNoRendererErrors,
  launchWithMarkdown
} from './helpers'

// Resizing the window rewraps the text, so a fixed `scrollTop` stops pointing
// at the same words: widening the window shortened the file and left the view
// below the last line, on a screen of blank space. The editor now keeps the
// text that was at the top of the view at the top after a resize.

const filler =
  'The quick brown fox jumps over the lazy dog while the editor rewraps every line as the window changes size. '

const longFile = `${Array.from(
  { length: 80 },
  (_, i) => `Paragraph ${i + 1}. ${filler.repeat(4)}`
).join('\n\n')}\n`

const setWindowSize = async(
  app: ElectronApplication,
  page: Page,
  width: number,
  height: number
) => {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.unmaximize()
      win.setSize(size.width, size.height)
    },
    { width, height }
  )
  await page.waitForFunction((w) => Math.abs(window.innerWidth - w) < 40, width)
  // Let the layout, the resize observer and the scroll settle.
  await page.waitForTimeout(400)
}

// Text of the block at the top edge of the scrolled view.
const topText = (page: Page, mode: 'wysiwyg' | 'source') =>
  page.evaluate((mode) => {
    const container = document.querySelector(
      mode === 'source' ? '.source-code' : '.editor-component'
    ) as HTMLElement
    const blocks = document.querySelectorAll(
      mode === 'source'
        ? '.source-code .CodeMirror-code > div'
        : '.editor-component .mu-container > *'
    )
    const edge = container.getBoundingClientRect().top + 1
    for (const block of Array.from(blocks)) {
      if (block.getBoundingClientRect().bottom > edge) {
        // A source line also holds its line number; read the text alone.
        const text = mode === 'source' ? block.querySelector('.CodeMirror-line') : block
        return (text?.textContent ?? '').slice(0, 14)
      }
    }
    return ''
  }, mode)

const scrollToParagraph = (page: Page, mode: 'wysiwyg' | 'source', paragraph: number) =>
  page.evaluate(
    ({ mode, paragraph }) => {
      const container = document.querySelector(
        mode === 'source' ? '.source-code' : '.editor-component'
      ) as HTMLElement
      const blocks = Array.from(
        document.querySelectorAll(
          mode === 'source'
            ? '.source-code .CodeMirror-code > div'
            : '.editor-component .mu-container > *'
        )
      )
      const target = blocks.find((block) => {
        const text = mode === 'source' ? block.querySelector('.CodeMirror-line') : block
        return text?.textContent?.startsWith(`Paragraph ${paragraph}.`)
      })!
      container.scrollTop +=
        target.getBoundingClientRect().top - container.getBoundingClientRect().top + 5
    },
    { mode, paragraph }
  )

test.describe('Resizing the window keeps the scroll position', () => {
  let app: ElectronApplication
  let page: Page

  test.beforeEach(async() => {
    const launched = await launchWithMarkdown(longFile, {
      suppressErrorDialog: true,
      // Let the text use the whole width, so every resize rewraps it.
      preferences: { editorLineWidth: '100%' }
    })
    app = launched.app
    page = launched.page
    await setWindowSize(app, page, 700, 700)
  })

  test.afterEach(async() => {
    if (app) {
      await expectNoRendererErrors(app)
      await app.close()
    }
  })

  test('the same paragraph stays at the top in the editor', async() => {
    await scrollToParagraph(page, 'wysiwyg', 60)
    await page.waitForTimeout(200)
    expect(await topText(page, 'wysiwyg')).toBe('Paragraph 60. ')

    await setWindowSize(app, page, 1400, 700)
    expect(await topText(page, 'wysiwyg')).toBe('Paragraph 60. ')

    await setWindowSize(app, page, 600, 500)
    expect(await topText(page, 'wysiwyg')).toBe('Paragraph 60. ')
  })

  test('the same line stays at the top in source mode', async() => {
    await enterSourceMode(page, app)
    await scrollToParagraph(page, 'source', 50)
    await page.waitForTimeout(200)
    expect(await topText(page, 'source')).toBe('Paragraph 50. ')

    await setWindowSize(app, page, 1400, 700)
    expect(await topText(page, 'source')).toBe('Paragraph 50. ')

    await setWindowSize(app, page, 650, 600)
    expect(await topText(page, 'source')).toBe('Paragraph 50. ')
    await exitSourceMode(page, app)
  })

  test('the start of the file stays at the top', async() => {
    await page.evaluate(() => {
      ;(document.querySelector('.editor-component') as HTMLElement).scrollTop = 0
    })
    await page.waitForTimeout(200)
    await setWindowSize(app, page, 1400, 700)
    expect(await topText(page, 'wysiwyg')).toBe('Paragraph 1. T')
    await setWindowSize(app, page, 600, 700)
    expect(await topText(page, 'wysiwyg')).toBe('Paragraph 1. T')
  })
})
