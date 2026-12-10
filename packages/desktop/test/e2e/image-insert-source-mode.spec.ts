import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import {
  clickMenuById,
  enterSourceMode,
  exitSourceMode,
  getMarkdownContent,
  launchWithMarkdown,
  placeCaretInEditor,
  setSourceMarkdown
} from './helpers'

// An inserted local image shows as a `![loading-…](path)` placeholder while the
// main process copies it into the assets folder. Toggling source mode during
// the copy used to strand that placeholder in the document for good.

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)
const COPY_CHANNEL = 'mt::fs::copy-with-content-hash'
const srcInput = '.mu-image-selector input.src'
const COPIED_IMAGE_LINK = /!\[\]\(assets\/[0-9a-f]{40}\.png\)/

type GateGlobals = typeof globalThis & {
  __originalImageCopy?: (...args: unknown[]) => unknown
  __releaseImageCopy?: () => void
}

// Hold every image copy until `releaseImageCopy`, so the test decides whether
// it lands before, during or after source mode.
const holdImageCopy = (app: ElectronApplication): Promise<void> =>
  app.evaluate(({ ipcMain }, channel) => {
    const g = globalThis as GateGlobals
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, GateGlobals['__originalImageCopy']> })
      ._invokeHandlers
    g.__originalImageCopy ??= handlers.get(channel)
    const original = g.__originalImageCopy
    if (!original) throw new Error(`no ${channel} handler`)
    const gate = new Promise<void>((resolve) => {
      g.__releaseImageCopy = resolve
    })
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, async(...args: unknown[]) => {
      await gate
      return original(...args)
    })
  }, COPY_CHANNEL)

const releaseImageCopy = (app: ElectronApplication): Promise<void> =>
  app.evaluate(() => (globalThis as GateGlobals).__releaseImageCopy?.())

const isImageToolOpen = (selector: string): boolean => {
  const wrapper = document.querySelector(selector)?.closest<HTMLElement>('.mu-image-selector-wrapper')
  return wrapper?.style.opacity === '1'
}

const imageRaws = (page: Page): Promise<string[]> =>
  page.$$eval('.editor-component .mu-inline-image[data-raw]', (els) =>
    els.map((el) => el.getAttribute('data-raw') ?? '')
  )

const sourceText = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const cm = document.querySelector('.source-code .CodeMirror') as
      | (Element & { CodeMirror?: { getValue(): string } })
      | null
    return cm?.CodeMirror?.getValue() ?? ''
  })

// Insert through the image tool and return once its placeholder is showing.
const startImageInsert = async(page: Page, app: ElectronApplication, imagePath: string): Promise<void> => {
  await placeCaretInEditor(page)
  await clickMenuById(app, 'imageMenuItem')
  await page.waitForFunction(isImageToolOpen, srcInput, { timeout: 5000 })
  await page.fill(srcInput, imagePath)
  await page.press(srcInput, 'Enter')
  await expect.poll(async() => (await imageRaws(page)).join('\n'), { timeout: 5000 }).toContain('![loading-')
}

test.describe('Image copy that finishes around a source-mode toggle', () => {
  let app: ElectronApplication
  let page: Page
  let sourceDir: string
  let imagePath: string

  test.beforeAll(async() => {
    const launched = await launchWithMarkdown('first\n')
    app = launched.app
    page = launched.page
    sourceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskbuddy-e2e-image-src-'))
    imagePath = path.join(sourceDir, 'shot.png')
    fs.writeFileSync(imagePath, PNG)
    await page.evaluate((payload) => {
      window.electron.ipcRenderer.send('mt::set-user-preference', payload)
    }, { imageInsertAction: 'folder', imagePreferRelativeDirectory: true })
    await page.waitForTimeout(500)
  })

  test.beforeEach(async() => {
    await setSourceMarkdown(page, app, 'first\n')
    await holdImageCopy(app)
  })

  test.afterAll(async() => {
    if (app) await app.close()
    fs.rmSync(sourceDir, { recursive: true, force: true })
  })

  test('lands after leaving source mode', async() => {
    await startImageInsert(page, app, imagePath)
    await enterSourceMode(page, app)
    expect(await sourceText(page)).toContain('![loading-')
    await exitSourceMode(page, app)

    await releaseImageCopy(app)

    await expect.poll(async() => (await imageRaws(page)).join('\n'), { timeout: 10000 }).toMatch(COPIED_IMAGE_LINK)
    const markdown = await getMarkdownContent(page, app)
    expect(markdown).toMatch(COPIED_IMAGE_LINK)
    expect(markdown).not.toContain('loading-')
  })

  test('lands while source mode is up', async() => {
    await startImageInsert(page, app, imagePath)
    await enterSourceMode(page, app)

    await releaseImageCopy(app)

    await expect.poll(() => sourceText(page), { timeout: 10000 }).toMatch(COPIED_IMAGE_LINK)
    expect(await sourceText(page)).not.toContain('loading-')
    await exitSourceMode(page, app)
    const raws = (await imageRaws(page)).join('\n')
    expect(raws).toMatch(COPIED_IMAGE_LINK)
    expect(raws).not.toContain('loading-')
  })
})
