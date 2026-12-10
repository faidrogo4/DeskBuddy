import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { parse, compileScript } from 'vue/compiler-sfc'
import ts from 'typescript'
import { computed, ref, shallowRef } from 'vue'
import CodeMirror from 'codemirror'
import { replaceImagePlaceholder } from '../../../src/renderer/src/util/imagePlaceholder'

// `handleImageAction` lives as a <script setup> closure in sourceCode.vue
// (registered on the `image-action` bus during onMounted). The desktop unit
// runner ships no @vitejs/plugin-vue and no @vue/test-utils, so the SFC cannot
// be imported or mounted directly. Instead, compile the *real* source at
// runtime, swap its imports for injected stubs, and run setup() to grab the
// closure off the dev-mode `__returned__` bindings. This drives the actual
// product algorithm and re-reads the file every run, so it cannot drift.

const here = dirname(fileURLToPath(import.meta.url))
const vuePath = resolve(here, '../../../src/renderer/src/components/editorWithTabs/sourceCode.vue')

interface SetupBindings {
  editor: { value: unknown }
  handleImageAction: (payload: unknown) => void
}

interface SetupModule {
  default: { setup: (props: unknown, ctx: { expose: () => void }) => SetupBindings }
}

const loadComponent = (deps: Record<string, unknown>) => {
  const src = readFileSync(vuePath, 'utf8')
  const { descriptor } = parse(src)
  const compiled = compileScript(descriptor, { id: 'test' })
  // Drop every import; bindings come from the injected `__deps` object so the
  // store/codeMirror/muya/config modules never load.
  const parsed = ts.createSourceFile('sourceCode.ts', compiled.content, ts.ScriptTarget.Latest, true)
  const noImports = parsed.statements
    .filter(statement => !ts.isImportDeclaration(statement))
    .map(statement => compiled.content.slice(statement.getFullStart(), statement.end))
    .join('\n')
  // esbuild's transformSync trips over jsdom's TextEncoder realm, so transpile
  // the TS away with the (pure-JS) typescript compiler.
  const js = ts.transpileModule(noImports, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText
  // Running the compiled setup needs the Function constructor; there is no
  // module loader to hand it the swapped-in dependency object otherwise.
  // eslint-disable-next-line no-new-func
  const factory = new Function(
    '__deps',
    'exports',
    'module',
    `const { _defineComponent, computed, ref, shallowRef, watch, onMounted, onBeforeUnmount, nextTick,
      createEditorPaneBus, ResizeObserver,
      useEditorStore, usePreferencesStore, storeToRefs, codeMirror,
      setCursorAtFirstLine, setTextDirection, getWordCount, adjustCursor, bus,
      oneDarkThemes, railscastsThemes, replaceImagePlaceholder } = __deps
    ${js}
    return module.exports`
  ) as (deps: Record<string, unknown>, exports: object, module: object) => SetupModule
  const m = { exports: {} as Record<string, unknown> }
  const exported = factory(deps, m.exports, m)
  return exported.default
}

const makeDeps = (over: Record<string, unknown> = {}) => ({
  _defineComponent: (o: unknown) => o,
  ref,
  shallowRef,
  computed,
  createEditorPaneBus: () => ({ on: () => {}, off: () => {}, emit: () => {} }),
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  watch: () => {},
  onMounted: () => {},
  onBeforeUnmount: () => {},
  nextTick: () => Promise.resolve(),
  useEditorStore: () => ({ LISTEN_FOR_CONTENT_CHANGE: () => {} }),
  usePreferencesStore: () => ({}),
  storeToRefs: () => ({ theme: ref(''), sourceCode: ref(true), currentFile: ref(null) }),
  codeMirror: () => ({}),
  setCursorAtFirstLine: vi.fn(),
  setTextDirection: () => {},
  getWordCount: () => 0,
  adjustCursor: (c: unknown) => c,
  bus: { on: () => {}, off: () => {}, emit: () => {} },
  oneDarkThemes: [],
  railscastsThemes: [],
  replaceImagePlaceholder,
  ...over
})

// CodeMirror measures text through Range rects, which jsdom does not lay out.
const emptyRect = { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
Range.prototype.getBoundingClientRect = () => ({ ...emptyRect, toJSON: () => emptyRect }) as DOMRect
Range.prototype.getClientRects = () =>
  ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList

const makeCM = (value: string, caret: CodeMirror.Position = { line: 0, ch: 0 }): CodeMirror.Editor => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const cm = CodeMirror(host, { value })
  cm.setCursor(caret)
  return cm
}

const bootHandler = (cm: CodeMirror.Editor) => {
  const comp = loadComponent(makeDeps())
  const ret = comp.setup(
    { markdown: '', muyaIndexCursor: null, textDirection: 'ltr' },
    { expose: () => {} }
  )
  ret.editor.value = cm
  return ret.handleImageAction
}

const caret = (cm: CodeMirror.Editor) => {
  const { line, ch } = cm.getCursor()
  return { line, ch }
}

describe('sourceCode handleImageAction', () => {
  it('swaps the placeholder for the final link and leaves the rest of the line', () => {
    const cm = makeCM('see ![loading-mu-4](/tmp/a.png) and (more)')
    bootHandler(cm)({ id: 'loading-mu-4', result: 'assets/b.png', alt: 'cat' })
    expect(cm.getValue()).toBe('see ![cat](assets/b.png) and (more)')
  })

  it('leaves the other lines alone', () => {
    const cm = makeCM('before\n![loading-mu-4](/tmp/a.png)\nafter')
    bootHandler(cm)({ id: 'loading-mu-4', result: 'b.png', alt: '' })
    expect(cm.getValue()).toBe('before\n![](b.png)\nafter')
  })

  it('shifts a caret after the image by the change in length', () => {
    // The 27-char placeholder becomes the 10-char `![](b.png)`.
    const cm = makeCM('![loading-mu-4](/tmp/a.png) tail', { line: 0, ch: 28 })
    bootHandler(cm)({ id: 'loading-mu-4', result: 'b.png', alt: '' })
    expect(caret(cm)).toEqual({ line: 0, ch: 11 })
  })

  it('moves a caret inside the placeholder to the end of the new link', () => {
    const cm = makeCM('![loading-mu-4](/tmp/a.png) tail', { line: 0, ch: 5 })
    bootHandler(cm)({ id: 'loading-mu-4', result: 'b.png', alt: '' })
    expect(caret(cm)).toEqual({ line: 0, ch: 10 })
  })

  it('leaves a caret before the image or on another line where it was', () => {
    const before = makeCM('ab ![loading-mu-4](/tmp/a.png)', { line: 0, ch: 2 })
    bootHandler(before)({ id: 'loading-mu-4', result: 'b.png', alt: '' })
    expect(caret(before)).toEqual({ line: 0, ch: 2 })

    const below = makeCM('![loading-mu-4](/tmp/a.png)\nplain text', { line: 1, ch: 4 })
    bootHandler(below)({ id: 'loading-mu-4', result: 'b.png', alt: '' })
    expect(caret(below)).toEqual({ line: 1, ch: 4 })
  })

  it('makes the swap one undo step that brings the placeholder back', () => {
    const cm = makeCM('x ![loading-mu-4](/tmp/a.png)')
    bootHandler(cm)({ id: 'loading-mu-4', result: 'b.png', alt: '' })
    expect(cm.historySize().undo).toBe(1)
    cm.undo()
    expect(cm.getValue()).toBe('x ![loading-mu-4](/tmp/a.png)')
  })

  it('does nothing once the placeholder was deleted', () => {
    const cm = makeCM('see loading-mu-4 mentioned', { line: 0, ch: 3 })
    bootHandler(cm)({ id: 'loading-mu-4', result: 'b.png', alt: '' })
    expect(cm.getValue()).toBe('see loading-mu-4 mentioned')
    expect(cm.historySize().undo).toBe(0)
    expect(caret(cm)).toEqual({ line: 0, ch: 3 })
  })
})
