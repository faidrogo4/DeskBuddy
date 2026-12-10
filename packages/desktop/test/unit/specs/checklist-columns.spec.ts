import { describe, expect, it } from 'vitest'
import type { TState } from '@muyajs/core'
import {
  addChecklistColumn,
  breakOutAllChecklists,
  breakOutChecklist,
  renderedColumnCount
} from '@/components/editorWithTabs/checklistColumns'

interface Node {
  name: string
  meta?: Record<string, unknown>
  text?: string
  children?: Node[]
}

const checklist = (text: string, marker = '-'): Node => ({
  name: 'task-list',
  meta: { loose: false, marker },
  children: [{ name: 'task-list-item', meta: { checked: false }, children: [{ name: 'paragraph', text }] }]
})
const numbered = (text: string, delimiter = '.'): Node => ({
  name: 'task-list',
  meta: { ordered: true, start: 1, delimiter, loose: false },
  children: [{ name: 'task-list-item', meta: { checked: false }, children: [{ name: 'paragraph', text }] }]
})
const paragraph = (text: string): Node => ({ name: 'paragraph', text })

const state = (...nodes: Node[]): TState[] => nodes as unknown as TState[]
const nodes = (result: TState[] | null | undefined): Node[] => (result ?? []) as unknown as Node[]

/** Each block as a short label: a checklist by its first item and marker, a divider as `---`. */
const outline = (result: TState[] | null | undefined): string[] =>
  nodes(result).map((node) => {
    if (node.name === 'thematic-break') return '---'
    if (node.name !== 'task-list') return node.text ?? node.name
    const text = node.children?.[0]?.children?.[0]?.text ?? ''
    const meta = node.meta ?? {}
    return `${text || '(empty)'}${meta.ordered ? String(meta.delimiter) : String(meta.marker)}`
  })

/** No two neighbouring lists that Markdown would read back as one. */
const expectListsApart = (result: TState[] | null): void => {
  const list = nodes(result)
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]]
    if (a.name !== 'task-list' || b.name !== 'task-list') continue
    if (!!a.meta?.ordered !== !!b.meta?.ordered) continue
    const key = a.meta?.ordered ? 'delimiter' : 'marker'
    expect(a.meta?.[key], `lists ${i - 1} and ${i}`).not.toBe(b.meta?.[key])
  }
}

describe('addChecklistColumn', () => {
  it('puts an empty checklist right after the clicked one and returns where its item is', () => {
    const doc = state(paragraph('intro'), checklist('a'))
    const result = addChecklistColumn(doc, 0)
    expect(outline(result?.state)).toEqual(['intro', 'a-', '(empty)*'])
    expect(result?.cursorPath).toEqual([2, 'children', 0, 'children', 0, 'text'])
    expect(outline(doc)).toEqual(['intro', 'a-'])
  })

  it('picks a marker neither neighbour uses when the new column goes in the middle', () => {
    const result = addChecklistColumn(state(checklist('a', '-'), checklist('b', '*')), 0)
    expect(outline(result?.state)).toEqual(['a-', '(empty)+', 'b*'])
  })

  it('finds a checklist nested in a quote and addresses the new one inside it', () => {
    const quote: Node = { name: 'block-quote', children: [paragraph('q'), checklist('a')] }
    const result = addChecklistColumn(state(checklist('first'), quote), 1)
    const inner = nodes(result?.state)[1].children as unknown as TState[]
    expect(outline(inner)).toEqual(['q', 'a-', '(empty)*'])
    expect(result?.cursorPath).toEqual([1, 'children', 2, 'children', 0, 'children', 0, 'text'])
  })

  it('counts only outermost checklists, like close-out does', () => {
    const parent: Node = {
      name: 'task-list',
      meta: { loose: false, marker: '-' },
      children: [
        {
          name: 'task-list-item',
          meta: { checked: false },
          children: [paragraph('parent'), checklist('child', '*')]
        }
      ]
    }
    const result = addChecklistColumn(state(parent, paragraph('x'), checklist('next')), 1)
    expect(outline(result?.state)).toEqual(['parent-', 'x', 'next-', '(empty)*'])
  })

  it('returns null for a checklist that is not there', () => {
    expect(addChecklistColumn(state(paragraph('no lists')), 0)).toBeNull()
  })
})

describe('breakOutChecklist', () => {
  const three = () => state(checklist('a', '-'), checklist('b', '*'), checklist('c', '-'), paragraph('after'))

  it('leaves the first column in place behind a divider', () => {
    expect(outline(breakOutChecklist(three(), 0))).toEqual(['a-', '---', 'b*', 'c-', 'after'])
  })

  it('leaves the last column in place behind a divider', () => {
    expect(outline(breakOutChecklist(three(), 2))).toEqual(['a-', 'b*', '---', 'c-', 'after'])
  })

  it('moves a middle column below the section and keeps its neighbours separate lists', () => {
    const result = breakOutChecklist(three(), 1)
    // a and c both used `-`; side by side they would read back as one list.
    expect(outline(result)).toEqual(['a-', 'c*', '---', 'b*', 'after'])
    expectListsApart(result)
  })

  it('re-alternates numbered checklists, which have only two delimiters', () => {
    const doc = state(numbered('a', '.'), numbered('b', ')'), numbered('c', '.'), numbered('d', ')'))
    const result = breakOutChecklist(doc, 1)
    expect(outline(result)).toEqual(['a.', 'c)', 'd.', '---', 'b)'])
    expectListsApart(result)
  })

  it('does nothing to a checklist that is alone in its section', () => {
    expect(breakOutChecklist(state(checklist('a'), paragraph('p'), checklist('b')), 0)).toBeNull()
  })
})

describe('breakOutAllChecklists', () => {
  it('puts a divider between every column, in order', () => {
    const doc = state(paragraph('before'), checklist('a', '-'), checklist('b', '*'), checklist('c', '-'))
    expect(outline(breakOutAllChecklists(doc, 2))).toEqual(['before', 'a-', '---', 'b*', '---', 'c-'])
  })

  it('only splits the clicked section', () => {
    const doc = state(checklist('a', '-'), checklist('b', '*'), paragraph('p'), checklist('c', '-'), checklist('d', '*'))
    expect(outline(breakOutAllChecklists(doc, 3))).toEqual(['a-', 'b*', 'p', 'c-', '---', 'd*'])
  })

  it('returns a single-checklist section unchanged as null', () => {
    expect(breakOutAllChecklists(state(checklist('a')), 0)).toBeNull()
  })
})

describe('renderedColumnCount', () => {
  it('counts the task lists directly next to the clicked one', () => {
    const container = document.createElement('div')
    container.innerHTML =
      '<ul class="mu-task-list"></ul><p></p><ul class="mu-task-list"></ul><ol class="mu-task-list"></ol><ul class="mu-task-list"></ul><hr>'
    const lists = container.querySelectorAll('.mu-task-list')
    expect(renderedColumnCount(lists[0])).toBe(1)
    expect(renderedColumnCount(lists[2])).toBe(3)
  })
})
