import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearChecklists,
  countChecklist,
  decorateChecklists,
  type ChecklistLabels
} from '@/components/editorWithTabs/checklistSections'

const labels: ChecklistLabels = {
  progress: (done, total, percent) => `${done}/${total} ${percent}%`,
  complete: (total) => `all ${total}`,
  completed: 'Completed'
}

/** A task item in muya's DOM shape: checkbox, paragraph, optional nested task list. */
const item = (text: string, checked: boolean, nested = ''): string =>
  `<li class="mu-task-list-item"><input class="mu-task-list-checkbox${
    checked ? ' mu-checkbox-checked' : ''
  }" type="checkbox"><p class="mu-paragraph">${text}</p>${nested}</li>`

const list = (items: string, tag: 'ul' | 'ol' = 'ul'): string => `<${tag} class="mu-task-list">${items}</${tag}>`

let container: HTMLElement

const root = (index = 0): HTMLElement => container.querySelectorAll<HTMLElement>(':scope > .mu-task-list')[index]

beforeEach(() => {
  container = document.createElement('div')
})

describe('checklist sections', () => {
  it('counts every item, sub-items included', () => {
    container.innerHTML = list(
      item('a', false) + item('b', true, list(item('b1', true) + item('b2', false))) + item('c', false)
    )
    expect(countChecklist(root())).toEqual({ done: 2, total: 5, closed: 0 })
  })

  it('labels the outermost list with its progress and leaves nested lists plain', () => {
    container.innerHTML = list(item('a', true) + item('b', false, list(item('b1', false) + item('b2', false))))
    decorateChecklists(container, labels)

    expect(root().getAttribute('data-checklist-progress')).toBe('1/4 25%')
    expect(root().style.getPropertyValue('--checklist-progress')).toBe('25%')
    expect(root().hasAttribute('data-checklist-complete')).toBe(false)
    const nested = root().querySelector('.mu-task-list') as HTMLElement
    expect(nested.hasAttribute('data-checklist-progress')).toBe(false)
  })

  it('marks a fully checked list complete', () => {
    container.innerHTML = list(item('a', true) + item('b', true))
    decorateChecklists(container, labels)
    expect(root().getAttribute('data-checklist-progress')).toBe('all 2')
    expect(root().hasAttribute('data-checklist-complete')).toBe(true)
  })

  it('puts the Completed divider above the first checked item once checked items are at the end', () => {
    container.innerHTML = list(item('a', false) + item('b', false) + item('c', true) + item('d', true))
    decorateChecklists(container, labels)
    const flagged = Array.from(root().children).map((li) => li.hasAttribute('data-checklist-first-done'))
    expect(flagged).toEqual([false, false, true, false])
    expect(root().style.getPropertyValue('--checklist-done-label')).toBe('"Completed"')
  })

  it('shows no divider while checked items are still mixed in (file opened unsorted)', () => {
    container.innerHTML = list(item('a', false) + item('b', true) + item('c', false))
    decorateChecklists(container, labels)
    expect(root().querySelector('[data-checklist-first-done]')).toBeNull()
  })

  it('shows no divider when everything is checked, or for numbered lists that keep their order', () => {
    container.innerHTML =
      list(item('a', true) + item('b', true)) + list(item('a', false) + item('b', true), 'ol')
    decorateChecklists(container, labels)
    expect(container.querySelector('[data-checklist-first-done]')).toBeNull()
    expect(root(1).getAttribute('data-checklist-progress')).toBe('1/2 50%')
  })

  it('removes every trace when turned off', () => {
    container.innerHTML = list(item('a', false) + item('b', true))
    decorateChecklists(container, labels)
    clearChecklists(container)
    expect(root().getAttributeNames().filter((name) => name.startsWith('data-checklist'))).toEqual([])
    expect(root().getAttribute('style') ?? '').toBe('')
    expect(root().querySelector('[data-checklist-first-done]')).toBeNull()
  })
})

describe('closed-out items', () => {
  const closed = (text: string): string =>
    `<li class="mu-task-list-item mu-task-list-item-closed"><input class="mu-task-list-checkbox" type="checkbox"><p class="mu-paragraph">${text}</p></li>`
  const withClosedOut: ChecklistLabels = { ...labels, closedOut: (count) => `${count} closed` }

  it('leaves closed items out of the progress and names them', () => {
    container.innerHTML = list(item('a', true) + item('b', false) + closed('c') + closed('d'))
    expect(countChecklist(root())).toEqual({ done: 1, total: 2, closed: 2 })
    decorateChecklists(container, withClosedOut)
    expect(root().getAttribute('data-checklist-progress')).toBe('1/2 50% · 2 closed')
  })

  it('marks a list complete once everything left open is checked', () => {
    container.innerHTML = list(item('a', true) + closed('b'))
    decorateChecklists(container, withClosedOut)
    expect(root().getAttribute('data-checklist-progress')).toBe('all 1 · 1 closed')
    expect(root().hasAttribute('data-checklist-complete')).toBe(true)
  })

  it('labels a list that is all closed out', () => {
    container.innerHTML = list(closed('a') + closed('b'))
    decorateChecklists(container, withClosedOut)
    expect(root().getAttribute('data-checklist-progress')).toBe('2 closed')
    expect(root().hasAttribute('data-checklist-complete')).toBe(false)
  })
})

describe('checklist columns', () => {
  const columns = (): Array<string | null> =>
    Array.from(container.querySelectorAll<HTMLElement>(':scope > .mu-task-list')).map((el) => {
      const count = el.getAttribute('data-checklist-columns')
      return count && `${count}${el.hasAttribute('data-checklist-column-last') ? ' last' : ''}`
    })

  it('marks checklists that sit directly next to each other as one row', () => {
    container.innerHTML =
      list(item('a', false)) + list(item('b', false), 'ol') + list(item('c', false)) + '<hr>' + list(item('d', false))
    decorateChecklists(container, labels)
    expect(columns()).toEqual(['3', '3', '3 last', null])
    expect(root(1).style.getPropertyValue('--checklist-columns')).toBe('3')
  })

  it('does not count a nested list as a column', () => {
    container.innerHTML = list(item('a', false, list(item('a1', false)))) + '<p>x</p>' + list(item('b', false))
    decorateChecklists(container, labels)
    expect(columns()).toEqual([null, null])
  })

  it('drops the columns once a checklist is split off or the decoration is cleared', () => {
    container.innerHTML = list(item('a', false)) + list(item('b', false))
    decorateChecklists(container, labels)
    expect(columns()).toEqual(['2', '2 last'])

    root(0).after(document.createElement('hr'))
    decorateChecklists(container, labels)
    expect(columns()).toEqual([null, null])

    container.innerHTML = list(item('a', false)) + list(item('b', false))
    decorateChecklists(container, labels)
    clearChecklists(container)
    expect(columns()).toEqual([null, null])
    expect(root(0).style.getPropertyValue('--checklist-columns')).toBe('')
  })
})
