import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import {
  clickMenuById,
  launchWithMarkdown,
  placeCaretInEditor,
  setSourceMarkdown
} from './helpers'

// A copied image is named after a hash of its bytes, so re-inserting a source
// path whose file has since changed must produce a second asset instead of
// overwriting the first one that other documents may still reference.

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)
// Decoders ignore bytes after IEND, so this is still a valid PNG with a
// different hash.
const CHANGED_PNG = Buffer.concat([PNG, Buffer.from('changed')])

const srcInput = '.mu-image-selector input.src'
const COPIED_IMAGE_LINK = /!\[\]\((assets\/[0-9a-f]{40}\.png)\)/

const isImageToolOpen = (selector: string): boolean => {
  const wrapper = document.querySelector(selector)?.closest<HTMLElement>('.mu-image-selector-wrapper')
  return wrapper?.style.opacity === '1'
}

const insertImageFromPath = async(
  page: Page,
  app: ElectronApplication,
  imagePath: string
): Promise<string> => {
  await placeCaretInEditor(page)
  await clickMenuById(app, 'imageMenuItem')
  // The tool hides by going transparent and off-screen, which Playwright still
  // counts as visible, so a `visible` wait matched the previous insert's tool
  // before this click reached the renderer; the fill then went to a tool that
  // reopened and wiped it. Wait for this open to finish positioning instead.
  await page.waitForFunction(isImageToolOpen, srcInput, { timeout: 5000 })
  await page.fill(srcInput, imagePath)
  await page.press(srcInput, 'Enter')
  // Read each image's own markdown (`data-raw`) rather than the document via
  // source mode: the copy runs async behind a `![loading-…](src)` placeholder,
  // and a source-mode round trip before it lands drops the final link.
  let link = ''
  try {
    await expect
      .poll(
        async() => {
          const raws = await page.$$eval('.editor-component .mu-inline-image[data-raw]', (els) =>
            els.map((el) => el.getAttribute('data-raw') ?? '')
          )
          link = raws.map((raw) => raw.match(COPIED_IMAGE_LINK)?.[1]).find(Boolean) ?? ''
          return link
        },
        { timeout: 10000 }
      )
      .not.toBe('')
  } catch (error) {
    // This has only ever timed out on CI, which keeps no artifacts, so say
    // where the insert stalled: never applied, stuck on its placeholder, or
    // the image tool still open.
    const state = await page.evaluate((selector) => {
      const wrapper = document.querySelector(selector)?.closest<HTMLElement>('.mu-image-selector-wrapper')
      return {
        images: [...document.querySelectorAll('.editor-component .mu-inline-image')].map((el) =>
          el.getAttribute('data-raw')
        ),
        imageToolOpen: wrapper?.style.opacity === '1',
        imageToolInput: document.querySelector<HTMLInputElement>(selector)?.value,
        text: document.querySelector<HTMLElement>('.editor-component')?.innerText.slice(0, 200)
      }
    }, srcInput)
    throw new Error(`${(error as Error).message}\nEditor state: ${JSON.stringify(state)}`)
  }
  return link
}

test.describe('Copy image to the relative assets folder', () => {
  let app: ElectronApplication
  let page: Page
  let docDir: string
  let sourceDir: string

  test.beforeAll(async() => {
    const launched = await launchWithMarkdown('first\n')
    app = launched.app
    page = launched.page
    docDir = path.dirname(launched.filePath)
    sourceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskbuddy-e2e-image-src-'))
    await page.evaluate((payload) => {
      window.electron.ipcRenderer.send('mt::set-user-preference', payload)
    }, { imageInsertAction: 'folder', imagePreferRelativeDirectory: true })
    await page.waitForTimeout(500)
  })

  test.afterAll(async() => {
    if (app) await app.close()
    fs.rmSync(sourceDir, { recursive: true, force: true })
  })

  test('keeps the earlier asset when the same source path is re-inserted with new content', async() => {
    const source = path.join(sourceDir, 'shot.png')

    fs.writeFileSync(source, PNG)
    const firstLink = await insertImageFromPath(page, app, source)
    expect(fs.readFileSync(path.join(docDir, firstLink))).toEqual(PNG)

    fs.writeFileSync(source, CHANGED_PNG)
    await setSourceMarkdown(page, app, 'second\n')
    const secondLink = await insertImageFromPath(page, app, source)

    expect(secondLink).not.toBe(firstLink)
    expect(fs.readFileSync(path.join(docDir, firstLink))).toEqual(PNG)
    expect(fs.readFileSync(path.join(docDir, secondLink))).toEqual(CHANGED_PNG)
  })
})
