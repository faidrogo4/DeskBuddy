import { describe, expect, it } from 'vitest'
import type { TState } from '@muyajs/core'
import { MarkdownToState } from '@muyajs/core/state/markdownToState'
import ExportMarkdown from '@muyajs/core/state/stateToMarkdown'
import {
  checklistContext,
  closeOutBeforeToday,
  closeOutItems,
  closeOutList,
  outermostTaskLists,
  selectedOpenItems
} from '@/components/editorWithTabs/closeOut'

const today = { year: 2026, month: 12, day: 4 }

const parse = (markdown: string): TState[] =>
  new MarkdownToState({
    footnote: false,
    texMathDollars: false,
    texMathGfm: false,
    texMathSingleBackslash: false,
    texMathDoubleBackslash: false,
    trimUnnecessaryCodeBlockEmptyLines: false,
    frontMatter: true
  }).generate(markdown) as TState[]

const write = (state: TState[]): string => new ExportMarkdown({ listIndentation: 1 }).generate(state as never)

const LOG = [
  '# Log',
  '',
  '## Dec 2, 2026',
  '',
  '- [ ] old one',
  '- [x] old done',
  '',
  '## Dec 3, 2026',
  '',
  '- [ ] yesterday',
  '  - [ ] nested',
  '',
  'Some notes.',
  '',
  '## Dec 4, 2026',
  '',
  '- [ ] today',
  ''
].join('\n')

describe('closing out checklists', () => {
  it('closes the open items of one list, nested ones included', () => {
    const { state, closed } = closeOutList(parse(LOG), 1)
    expect(closed).toBe(2)
    expect(write(state)).toBe(LOG.replace('- [ ] yesterday', '- [-] yesterday').replace('- [ ] nested', '- [-] nested'))
  })

  it('closes every open item under a heading dated before today', () => {
    const { state, closed } = closeOutBeforeToday(parse(LOG), today)
    expect(closed).toBe(3)
    const markdown = write(state)
    expect(markdown).toContain('- [-] old one\n- [x] old done')
    expect(markdown).toContain('- [-] yesterday\n  - [-] nested')
    expect(markdown).toContain('- [ ] today')
  })

  it('leaves the original state alone and reports nothing to close', () => {
    const original = parse(LOG)
    const before = JSON.stringify(original)
    closeOutBeforeToday(original, today)
    expect(JSON.stringify(original)).toBe(before)
    expect(closeOutBeforeToday(parse('- [ ] undated\n'), today).closed).toBe(0)
  })

  it('closes only the items at the given positions, leaving done ones done', () => {
    // Items in order: old one, old done, yesterday, nested, today.
    const { state, closed } = closeOutItems(parse(LOG), [1, 2, 4])
    expect(closed).toBe(2)
    const markdown = write(state)
    expect(markdown).toContain('- [ ] old one\n- [x] old done')
    expect(markdown).toContain('- [-] yesterday\n  - [ ] nested')
    expect(markdown).toContain('- [-] today')
  })

  it('counts task lists inside other blocks the way the editor shows them', () => {
    const markdown = '- plain\n  - [ ] inside a bullet\n\n> - [ ] quoted\n\n- [ ] last\n'
    const { state, closed } = closeOutList(parse(markdown), 2)
    expect(closed).toBe(1)
    expect(write(state)).toContain('- [-] last')
    expect(write(state)).toContain('- [ ] quoted')
  })
})

/** A task item in muya's DOM shape. */
const item = (text: string, state: 'open' | 'done' | 'closed' = 'open', nested = ''): string =>
  `<li class="mu-task-list-item${state === 'closed' ? ' mu-task-list-item-closed' : ''}"><input class="mu-task-list-checkbox${
    state === 'done' ? ' mu-checkbox-checked' : ''
  }" type="checkbox"><p class="mu-paragraph"><span class="mu-paragraph-content">${text}</span></p>${nested}</li>`
const list = (items: string): string => `<ul class="mu-task-list">${items}</ul>`
const heading = (text: string): string => `<h2 class="mu-atx-heading"><span class="mu-content">${text}</span></h2>`

describe('checklistContext', () => {
  const root = document.createElement('div')
  root.innerHTML = [
    heading('Dec 3, 2026'),
    list(item('a') + item('b', 'done') + item('c', 'closed', list(item('c1')))),
    heading('Dec 4, 2026'),
    list(item('d') + item('e'))
  ].join('')

  it('finds the right-clicked list and its open items', () => {
    const target = root.querySelectorAll('.mu-paragraph-content')[3] ?? null
    expect(target?.textContent).toBe('c1')
    expect(checklistContext(root, target, today)).toEqual({ list: 0, listOpen: 2, beforeToday: 2 })
  })

  it('offers only the whole-file command outside a list', () => {
    expect(checklistContext(root, root.querySelector('.mu-content'), today)).toEqual({
      list: -1,
      listOpen: 0,
      beforeToday: 2
    })
  })

  it('treats nested lists as part of their outermost list', () => {
    expect(outermostTaskLists(root)).toHaveLength(2)
  })
})

describe('selectedOpenItems', () => {
  const root = document.createElement('div')
  root.innerHTML = list(
    item('first') + item('second', 'done') + item('third', 'open', list(item('third child'))) + item('fourth')
  )
  document.body.append(root)
  const text = (index: number): Text => root.querySelectorAll('.mu-paragraph-content')[index]?.firstChild as Text
  const range = (start: [Text, number], end: [Text, number]): Range => {
    const r = document.createRange()
    r.setStart(...start)
    r.setEnd(...end)
    return r
  }

  it('takes every open line the highlight touches, even partly, and skips done ones', () => {
    // From the middle of "first" to the middle of "third".
    expect(selectedOpenItems(root, range([text(0), 2], [text(2), 3]))).toEqual([0, 2])
  })

  it("leaves a highlighted parent's sub-items alone unless they are highlighted too", () => {
    expect(selectedOpenItems(root, range([text(2), 0], [text(2), 5]))).toEqual([2])
    expect(selectedOpenItems(root, range([text(2), 0], [text(3), 5]))).toEqual([2, 3])
  })

  it('ignores a line the highlight only reaches the start of', () => {
    // A triple click on "first" ends at the very start of the next line.
    expect(selectedOpenItems(root, range([text(0), 0], [text(1), 0]))).toEqual([0])
    expect(selectedOpenItems(root, range([text(3), 0], [text(4), 0]))).toEqual([3])
  })

  it('finds nothing without a highlight', () => {
    expect(selectedOpenItems(root, null)).toEqual([])
    expect(selectedOpenItems(root, range([text(0), 2], [text(0), 2]))).toEqual([])
  })
})
