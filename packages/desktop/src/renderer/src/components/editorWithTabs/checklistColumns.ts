import type { TState } from '@muyajs/core'

/**
 * Checklist columns: task lists that sit directly next to each other, with no
 * other block between them, make up one checklist section and are drawn side
 * by side, one column each (see checklistSections.ts).
 *
 * The Markdown stays plain GFM. Two adjacent lists only stay two lists while
 * their bullet markers (or ordered delimiters) differ, so every edit here
 * re-checks that; and a `---` between two lists is what keeps broken-out lists
 * apart, because a blank line alone does not survive a save.
 *
 * Each command rewrites muya's state for one `replaceContent`, so it is one
 * undo step. Lists are addressed like close-out addresses them: by index among
 * the outermost task lists, in document order.
 */

interface StateNode {
  name: string
  meta?: Record<string, unknown>
  text?: string
  children?: StateNode[]
}

type StatePath = Array<string | number>

interface ListLocation {
  siblings: StateNode[]
  index: number
  /** JSON path of `siblings` itself; the list is at `[...path, index]`. */
  path: StatePath
}

const TASK_LIST = 'task-list'
const BULLET_MARKERS = ['-', '*', '+']
const ORDERED_DELIMITERS = ['.', ')']

const findTaskList = (state: StateNode[], target: number): ListLocation | null => {
  let seen = -1
  const visit = (siblings: StateNode[], path: StatePath): ListLocation | null => {
    for (let index = 0; index < siblings.length; index++) {
      const node = siblings[index]
      if (node.name === TASK_LIST) {
        // Lists nested in a task list belong to it, so they are not counted.
        if (++seen === target) return { siblings, index, path }
        continue
      }
      if (node.children) {
        const found = visit(node.children, [...path, index, 'children'])
        if (found) return found
      }
    }
    return null
  }
  return visit(state, [])
}

/** `[start, end)` of the run of adjacent task lists around `index`. */
const runAround = (siblings: StateNode[], index: number): { start: number; end: number } => {
  let start = index
  while (start > 0 && siblings[start - 1].name === TASK_LIST) start--
  let end = index + 1
  while (end < siblings.length && siblings[end].name === TASK_LIST) end++
  return { start, end }
}

type ListKind = { ordered: true; delimiter: string } | { ordered: false; marker: string }

const listKind = (node: StateNode | undefined): ListKind | null => {
  if (!node) return null
  const meta = node.meta ?? {}
  const ordered = node.name === 'order-list' || (node.name === TASK_LIST && meta.ordered === true)
  if (ordered) return { ordered: true, delimiter: String(meta.delimiter ?? '.') }
  if (node.name === 'bullet-list' || node.name === TASK_LIST) {
    return { ordered: false, marker: String(meta.marker ?? '-') }
  }
  return null
}

/** Whether Markdown would read `a` and `b`, written one after the other, as one list. */
const wouldMerge = (a: StateNode | undefined, b: StateNode | undefined): boolean => {
  const ka = listKind(a)
  const kb = listKind(b)
  if (!ka || !kb || ka.ordered !== kb.ordered) return false
  return ka.ordered ? ka.delimiter === (kb as typeof ka).delimiter : ka.marker === (kb as typeof ka).marker
}

const markerOf = (kind: ListKind): string => (kind.ordered ? kind.delimiter : kind.marker)

/**
 * Give each list in `siblings` that would merge into the list before it a
 * marker that list doesn't use, preferring one the list after doesn't use
 * either. A forced change can make the next pair clash, which the next step
 * of the loop fixes in turn. Lists that are already apart keep the markers the
 * user wrote.
 */
const keepListsApart = (siblings: StateNode[]): void => {
  for (let i = 1; i < siblings.length; i++) {
    const node = siblings[i]
    if (!wouldMerge(siblings[i - 1], node)) continue
    const kind = listKind(node) as ListKind
    const previous = markerOf(listKind(siblings[i - 1]) as ListKind)
    const after = listKind(siblings[i + 1])
    const next = after?.ordered === kind.ordered ? markerOf(after) : undefined
    const choices = kind.ordered ? ORDERED_DELIMITERS : BULLET_MARKERS
    const choice =
      choices.find((c) => c !== previous && c !== next) ?? (choices.find((c) => c !== previous) as string)
    node.meta = { ...node.meta, [kind.ordered ? 'delimiter' : 'marker']: choice }
  }
}

const divider = (): StateNode => ({ name: 'thematic-break', text: '---' })

const emptyChecklist = (): StateNode => ({
  name: TASK_LIST,
  meta: { loose: false, marker: '-' },
  children: [{ name: 'task-list-item', meta: { checked: false }, children: [{ name: 'paragraph', text: '' }] }]
})

const clone = (state: readonly TState[]): StateNode[] => structuredClone(state) as unknown as StateNode[]

export interface AddColumnResult {
  state: TState[]
  /** Path of the new checklist's first item text, for `muya.setCursor`. */
  cursorPath: StatePath
}

/** Insert an empty checklist right after list `target`, as the next column of its section. */
export const addChecklistColumn = (state: readonly TState[], target: number): AddColumnResult | null => {
  const next = clone(state)
  const found = findTaskList(next, target)
  if (!found) return null
  const { siblings, index, path } = found
  siblings.splice(index + 1, 0, emptyChecklist())
  keepListsApart(siblings)
  return {
    state: next as unknown as TState[],
    cursorPath: [...path, index + 1, 'children', 0, 'children', 0, 'text']
  }
}

/**
 * Take list `target` out of its section into one of its own. The first and
 * last columns stay where they are behind a divider; a middle column moves
 * below the section, so the columns on either side of it stay together.
 */
export const breakOutChecklist = (state: readonly TState[], target: number): TState[] | null => {
  const next = clone(state)
  const found = findTaskList(next, target)
  if (!found) return null
  const { siblings, index } = found
  const { start, end } = runAround(siblings, index)
  if (end - start < 2) return null
  if (index === start) {
    siblings.splice(index + 1, 0, divider())
  } else if (index === end - 1) {
    siblings.splice(index, 0, divider())
  } else {
    const [list] = siblings.splice(index, 1)
    siblings.splice(end - 1, 0, divider(), list)
  }
  keepListsApart(siblings)
  return next as unknown as TState[]
}

/** Split list `target`'s whole section into one section per list, in place. */
export const breakOutAllChecklists = (state: readonly TState[], target: number): TState[] | null => {
  const next = clone(state)
  const found = findTaskList(next, target)
  if (!found) return null
  const { siblings, index } = found
  const { start, end } = runAround(siblings, index)
  if (end - start < 2) return null
  for (let i = end - 1; i > start; i--) siblings.splice(i, 0, divider())
  return next as unknown as TState[]
}

const TASK_LIST_SELECTOR = '.mu-task-list'

/** How many columns the section holding rendered list `list` has. */
export const renderedColumnCount = (list: Element): number => {
  let count = 1
  for (let el = list.previousElementSibling; el?.matches(TASK_LIST_SELECTOR); el = el.previousElementSibling) count++
  for (let el = list.nextElementSibling; el?.matches(TASK_LIST_SELECTOR); el = el.nextElementSibling) count++
  return count
}
