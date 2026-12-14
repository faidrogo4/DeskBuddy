import type { TState } from '@muyajs/core'
import { itemDays, toDay, type Day, type DocumentPart, type ItemStatus } from '@/util/checklistDays'

/**
 * Closing out checklists: open items that won't get done are marked `- [-]`
 * (muya's `meta.closed`), so they stop counting as open. A closed item stays in
 * the file, dimmed and struck through, and reopens with a click on its box.
 *
 * Both commands rewrite muya's state and hand it back as one undo step; the
 * rendered editor is only read to find which list was right-clicked.
 */

interface StateNode {
  name: string
  meta?: Record<string, unknown>
  text?: string
  children?: StateNode[]
}

interface WalkedItem {
  node: StateNode
  /** Index of the outermost task list the item sits in. */
  list: number
}

const statusOfMeta = (meta: Record<string, unknown> | undefined): ItemStatus =>
  meta?.closed ? 'closed' : meta?.checked ? 'done' : 'open'

/** Headings and task items of `state` in document order. */
const walkState = (state: StateNode[]): { parts: DocumentPart[]; items: WalkedItem[] } => {
  const parts: DocumentPart[] = []
  const items: WalkedItem[] = []
  let lists = -1
  const visit = (nodes: StateNode[], list: number | null): void => {
    for (const node of nodes) {
      if (node.name === 'atx-heading' || node.name === 'setext-heading') {
        parts.push({ kind: 'heading', level: Number(node.meta?.level) || 1, text: node.text ?? '' })
        continue
      }
      let inList = list
      if (node.name === 'task-list' && list === null) inList = ++lists
      if (node.name === 'task-list-item' && inList !== null) {
        parts.push({ kind: 'item', status: statusOfMeta(node.meta) })
        items.push({ node, list: inList })
      }
      if (node.children) visit(node.children, inList)
    }
  }
  visit(state, null)
  return { parts, items }
}

export interface CloseOutResult {
  state: TState[]
  closed: number
}

const closeWhere = (
  state: readonly TState[],
  select: (item: WalkedItem, index: number, days: () => ReturnType<typeof itemDays>) => boolean,
  today: Day
): CloseOutResult => {
  const copy = structuredClone(state) as unknown as StateNode[]
  const { parts, items } = walkState(copy)
  let cached: ReturnType<typeof itemDays> | null = null
  const days = (): ReturnType<typeof itemDays> => (cached ??= itemDays(parts, today))
  let closed = 0
  items.forEach((item, index) => {
    if (statusOfMeta(item.node.meta) !== 'open' || !select(item, index, days)) return
    item.node.meta = { ...item.node.meta, checked: false, closed: true }
    closed++
  })
  return { state: copy as unknown as TState[], closed }
}

/** Close every open item in the `list`-th outermost task list, sub-items included. */
export const closeOutList = (state: readonly TState[], list: number): CloseOutResult =>
  closeWhere(state, (item) => item.list === list, toDay(new Date()))

/**
 * Close the open items at these positions among all the file's task items, in
 * document order (the order `selectedOpenItems` reports them in).
 */
export const closeOutItems = (state: readonly TState[], indices: readonly number[]): CloseOutResult => {
  const chosen = new Set(indices)
  return closeWhere(state, (_item, index) => chosen.has(index), toDay(new Date()))
}

/** Close every open item under a heading dated before `today`. */
export const closeOutBeforeToday = (state: readonly TState[], today: Day): CloseOutResult =>
  closeWhere(state, (_item, index, days) => days()[index] === 'past', today)

// ---------------------------------------------------------------------------
// The rendered editor
// ---------------------------------------------------------------------------

const TASK_LIST = '.mu-task-list'
const TASK_ITEM = 'li.mu-task-list-item'
const HEADING = '.mu-atx-heading, .mu-setext-heading'

export const renderedStatus = (item: Element): ItemStatus => {
  if (item.classList.contains('mu-task-list-item-closed')) return 'closed'
  return item.querySelector(':scope > .mu-task-list-checkbox.mu-checkbox-checked') ? 'done' : 'open'
}

/** Outermost task lists of a rendered document, in order; nested ones count toward them. */
export const outermostTaskLists = (root: Element): Element[] =>
  Array.from(root.querySelectorAll(TASK_LIST)).filter((list) => !list.parentElement?.closest(TASK_LIST))

/** Headings and task items of a rendered document, in order, with the item elements. */
export const scanRendered = (root: Element): { parts: DocumentPart[]; items: Element[] } => {
  const parts: DocumentPart[] = []
  const items: Element[] = []
  root.querySelectorAll(`${HEADING}, ${TASK_ITEM}`).forEach((element) => {
    if (element.matches(TASK_ITEM)) {
      parts.push({ kind: 'item', status: renderedStatus(element) })
      items.push(element)
    } else {
      const content = element.querySelector('.mu-content') ?? element
      parts.push({
        kind: 'heading',
        level: Number(element.tagName.slice(1)) || 1,
        text: content.textContent ?? ''
      })
    }
  })
  return { parts, items }
}

// A selection's boundary often sits at offset 0 of the next line (a triple
// click, or a drag that ends at a line's start), which DOM intersection counts
// as touching that line. So a line counts only if selected text is in it; a
// line with no text counts only when the selection runs past it on both sides.
const selectsTextIn = (range: Range, node: Node): boolean => {
  if (!range.intersectsNode(node)) return false
  const part = (node.ownerDocument ?? document).createRange()
  part.selectNodeContents(node)
  if (!part.toString().trim()) {
    return (
      range.compareBoundaryPoints(Range.START_TO_START, part) < 0 &&
      range.compareBoundaryPoints(Range.END_TO_END, part) > 0
    )
  }
  if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) {
    part.setStart(range.startContainer, range.startOffset)
  }
  if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) part.setEnd(range.endContainer, range.endOffset)
  return part.toString().trim().length > 0
}

/** The item's own line: everything in it but its checkbox and any nested lists. */
const ownLine = (item: Element): Element[] =>
  Array.from(item.children).filter((child) => !child.matches('input, ul, ol'))

/**
 * Positions, among all task items of `root` in document order, of the open
 * items whose own line `range` selects text in. A highlighted parent doesn't
 * take its sub-items along; only the lines actually highlighted count.
 */
export const selectedOpenItems = (root: Element, range: Range | null): number[] => {
  if (!range || range.collapsed) return []
  const selected: number[] = []
  scanRendered(root).items.forEach((item, index) => {
    if (renderedStatus(item) !== 'open') return
    if (ownLine(item).some((part) => selectsTextIn(range, part))) selected.push(index)
  })
  return selected
}

export interface ChecklistContext {
  /** Index of the outermost task list that was right-clicked, or -1. */
  list: number
  /** Open items in that list. */
  listOpen: number
  /** Open items in the whole file under a heading dated before today. */
  beforeToday: number
}

/** What the close-out commands would do for a right-click on `target` inside `root`. */
export const checklistContext = (root: Element, target: Element | null, today: Day): ChecklistContext => {
  const lists = outermostTaskLists(root)
  const clicked = target?.closest(TASK_ITEM) ? target.closest(TASK_LIST) : null
  const outer = clicked ? lists.find((list) => list.contains(clicked)) : undefined
  const list = outer ? lists.indexOf(outer) : -1
  const listOpen = outer
    ? Array.from(outer.querySelectorAll(TASK_ITEM)).filter((item) => renderedStatus(item) === 'open').length
    : 0
  const { parts } = scanRendered(root)
  const days = itemDays(parts, today)
  let beforeToday = 0
  let index = 0
  for (const part of parts) {
    if (part.kind !== 'item') continue
    if (part.status === 'open' && days[index] === 'past') beforeToday++
    index++
  }
  return { list, listOpen, beforeToday }
}

// With split panes every editor hears the menu's close-out command; the one
// that was right-clicked last is the one it is for.
let contextMenuOwner: object | null = null

export const claimContextMenu = (owner: object): void => {
  contextMenuOwner = owner
}

export const ownsContextMenu = (owner: object): boolean => contextMenuOwner === owner
