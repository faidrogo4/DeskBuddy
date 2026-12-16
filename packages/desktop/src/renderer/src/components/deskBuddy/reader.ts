import type { ChecklistItemInfo, DocumentSnapshot, TargetRef } from './commentary/types'

// Reads the rendered document of the active editor pane (muya's DOM) into a
// DocumentSnapshot, and finds the elements behind a TargetRef again so the
// buddy can walk to them. Only the WYSIWYG editor is read; source-code mode
// returns nothing.

const TASK_LIST = '.mu-task-list'
const TASK_ITEM = 'li.mu-task-list-item'
const CLOSED_ITEM = 'mu-task-list-item-closed'
const HEADING = '.mu-atx-heading, .mu-setext-heading'
const CODE_BLOCK = 'pre.mu-code-block'
const TABLE = 'figure.mu-table'
const IMAGE = '.mu-inline-image'
/** Markdown syntax muya renders but hides, like a heading's `#`. */
const HIDDEN = '.mu-hide, .mu-remove, .mu-language-input, .mu-code-copy, .mu-icon'

/** px of a line of text that must be in view for it to count as readable. */
const LINE = 16
/** px of a block (code, table, image) that must be in view for it to count as on screen. */
const BLOCK = 32

/** The part of the window where the active editor's document shows, in window px. */
export interface ViewArea {
  top: number
  bottom: number
}

/** Where `root` (the editor, which is its own scroll container) shows the document. */
export const viewArea = (root: Element): ViewArea => {
  const view = root.getBoundingClientRect()
  return { top: Math.max(view.top, 0), bottom: Math.min(view.bottom, window.innerHeight) }
}

/**
 * Whether the user can read `element`, a line of text such as a checklist
 * item or a heading: its first line at least sits wholly inside the area. Text
 * cut off at the top or bottom edge, or scrolled away, doesn't count.
 */
export const isReadable = (element: Element, area: ViewArea): boolean => {
  const rect = element.getBoundingClientRect()
  if (rect.height <= 0) return false
  const line = Math.min(rect.height, LINE)
  return rect.top >= area.top - 1 && rect.top + line <= area.bottom + 1
}

/** Whether enough of a block is in the area to be worth pointing at. */
export const isBlockShown = (element: Element, area: ViewArea): boolean => {
  const rect = element.getBoundingClientRect()
  if (rect.height <= 0) return false
  return Math.min(rect.bottom, area.bottom) - Math.max(rect.top, area.top) >= Math.min(rect.height, BLOCK)
}

export interface TargetElements {
  /** The block to highlight. */
  element: Element
  /** The part to stand beside and point at: the text itself where there is one. */
  anchor: Element
}

export interface ReadResult {
  snapshot: DocumentSnapshot
  resolve: (target: TargetRef) => TargetElements | null
  /** Where the document shows right now, so a target can be checked again just before pointing. */
  area: () => ViewArea
}

/** The active pane's WYSIWYG editor, which is also its scroll container. */
export const findActiveEditor = (doc: Document = document): HTMLElement | null => {
  const pane = doc.querySelector('.editor-pane.pane-active') ?? doc.querySelector('.editor-pane')
  if (!pane || pane.querySelector('.editor-wrapper.source')) return null
  return pane.querySelector<HTMLElement>('.editor-component.mu-editor')
}

/** Text as the user sees it, without the Markdown syntax muya hides. */
export const readableText = (element: Element): string => {
  let text = ''
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent ?? ''
      return
    }
    if (node instanceof Element && node.matches(HIDDEN)) return
    node.childNodes.forEach(walk)
  }
  walk(element)
  return text.replace(/\s+/g, ' ').trim()
}

const isChecked = (item: Element): boolean =>
  !!item.querySelector(':scope > .mu-task-list-checkbox.mu-checkbox-checked')

export const itemTextElement = (item: Element): Element =>
  item.querySelector(':scope > .mu-paragraph .mu-paragraph-content') ?? item

const outermostLists = (root: Element): Element[] =>
  Array.from(root.querySelectorAll(TASK_LIST)).filter(
    (list) => !list.parentElement?.closest(TASK_LIST)
  )

/** A list's items, nested ones included, leaving out items closed out with `- [-]`. */
const listItems = (list: Element): Element[] =>
  Array.from(list.querySelectorAll(TASK_ITEM)).filter((item) => !item.classList.contains(CLOSED_ITEM))

/** Every checklist item in the document, in order, for spotting checks and unchecks. */
export const readChecklistItems = (root: Element): ChecklistItemInfo[] =>
  outermostLists(root).flatMap((list) =>
    listItems(list).map((item) => ({ text: readableText(itemTextElement(item)), checked: isChecked(item) }))
  )

export const readDocument = (root: HTMLElement): ReadResult => {
  const area = viewArea(root)
  const readable = (element: Element): boolean => isReadable(element, area)
  const shown = (element: Element): boolean => isBlockShown(element, area)

  const lists = outermostLists(root)
  const headings = Array.from(root.querySelectorAll(HEADING))
  const codeBlocks = Array.from(root.querySelectorAll(CODE_BLOCK))
  const tables = Array.from(root.querySelectorAll(TABLE))
  const images = Array.from(root.querySelectorAll(IMAGE))
  const body = root.querySelector('.mu-container') ?? root
  const words = readableText(body)

  const snapshot: DocumentSnapshot = {
    checklists: lists.map((list) => {
      const items = listItems(list).map((item) => {
        const text = itemTextElement(item)
        return { text: readableText(text), checked: isChecked(item), visible: readable(text) }
      })
      const done = items.filter((item) => item.checked).length
      // A list counts as on screen when at least one of its items can be read;
      // a list that is all closed out has nothing to talk about.
      return { items, done, total: items.length, visible: items.some((item) => item.visible) }
    }),
    headings: headings.map((heading) => ({
      level: Number(heading.tagName.slice(1)) || 1,
      text: readableText(heading),
      visible: readable(heading)
    })),
    codeBlocks: codeBlocks.map((block) => ({
      language: block.querySelector('.mu-language-input')?.textContent?.trim() ?? '',
      visible: shown(block)
    })),
    tables: tables.map((table) => ({ visible: shown(table) })),
    images: images.map((image) => ({ visible: shown(image) })),
    wordCount: words ? words.split(' ').length : 0
  }

  const resolve = (target: TargetRef): TargetElements | null => {
    const pick = (elements: Element[], index: number, anchorSelector?: string): TargetElements | null => {
      const element = elements[index]
      if (!element) return null
      return { element, anchor: (anchorSelector && element.querySelector(anchorSelector)) || element }
    }
    switch (target.kind) {
      case 'checklist':
        return pick(lists, target.index)
      case 'checklistItem': {
        const list = lists[target.index]
        const item = list ? listItems(list)[target.item] : undefined
        return item ? { element: item, anchor: itemTextElement(item) } : null
      }
      case 'heading':
        return pick(headings, target.index, '.mu-content')
      case 'codeBlock':
        return pick(codeBlocks, target.index)
      case 'table':
        return pick(tables, target.index)
      case 'image':
        return pick(images, target.index)
    }
  }

  return { snapshot, resolve, area: () => viewArea(root) }
}
