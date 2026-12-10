/**
 * Checklist sections: each outermost task list in the editor is drawn as a box
 * with a progress bar, and a "Completed" divider above its first checked item.
 * Lists that sit directly next to each other are drawn side by side.
 *
 * This only decorates @muyajs/core's DOM, so the Markdown stays plain GFM. It
 * writes nothing but `data-checklist-*` attributes and CSS custom properties:
 * the observer below watches classes and children, so the decorator's own
 * writes never retrigger it. Moving checked items to the end is muya's
 * `autoMoveCheckedToEnd`, which the editor enables alongside this.
 */

const TASK_LIST = '.mu-task-list'
const TASK_ITEM = 'li.mu-task-list-item'
const CHECKED = 'mu-checkbox-checked'
/** An item closed out with `- [-]`: kept in the list but not counted toward it. */
const CLOSED = 'mu-task-list-item-closed'

export interface ChecklistLabels {
  progress: (done: number, total: number, percent: number) => string
  complete: (total: number) => string
  completed: string
  /** Appended to the progress when some items are closed out. */
  closedOut?: (count: number) => string
}

const isChecked = (item: Element): boolean =>
  !!item.querySelector(`:scope > .mu-task-list-checkbox.${CHECKED}`)

/**
 * The task items inside `list`, sub-items included: how many count toward it,
 * how many of those are checked, and how many are closed out.
 */
export const countChecklist = (list: Element): { done: number; total: number; closed: number } => {
  let done = 0
  let total = 0
  let closed = 0
  list.querySelectorAll(TASK_ITEM).forEach((item) => {
    if (item.classList.contains(CLOSED)) {
      closed++
      return
    }
    total++
    if (isChecked(item)) done++
  })
  return { done, total, closed }
}

const setAttr = (el: Element, name: string, value: string | null): void => {
  if (value === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name)
  } else if (el.getAttribute(name) !== value) {
    el.setAttribute(name, value)
  }
}

const setVar = (el: HTMLElement, name: string, value: string | null): void => {
  if (value === null) el.style.removeProperty(name)
  else if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value)
}

const setColumns = (list: HTMLElement, columns: number, last: boolean): void => {
  const many = columns > 1
  setAttr(list, 'data-checklist-columns', many ? String(columns) : null)
  setAttr(list, 'data-checklist-column-last', many && last ? '' : null)
  setVar(list, '--checklist-columns', many ? String(columns) : null)
}

const clear = (list: HTMLElement): void => {
  setAttr(list, 'data-checklist-progress', null)
  setAttr(list, 'data-checklist-complete', null)
  setVar(list, '--checklist-progress', null)
  setVar(list, '--checklist-done-label', null)
  setColumns(list, 1, false)
  for (const item of Array.from(list.children)) setAttr(item, 'data-checklist-first-done', null)
}

/**
 * Lay out task lists that sit directly next to each other as the columns of
 * one section (see checklistColumns.ts). `sections` are the outermost lists.
 */
const decorateColumns = (sections: HTMLElement[]): void => {
  const isSection = new Set<Element>(sections)
  let run: HTMLElement[] = []
  const flush = (): void => {
    run.forEach((list, index) => setColumns(list, run.length, index === run.length - 1))
    run = []
  }
  for (const list of sections) {
    const previous = list.previousElementSibling
    if (!(previous && isSection.has(previous) && run.includes(previous as HTMLElement))) flush()
    run.push(list)
  }
  flush()
}

export const decorateChecklists = (container: Element, labels: ChecklistLabels): void => {
  const sections: HTMLElement[] = []
  container.querySelectorAll<HTMLElement>(TASK_LIST).forEach((list) => {
    // Only the outermost list is a section; nested lists count toward it.
    if (list.parentElement?.closest(TASK_LIST)) {
      clear(list)
      return
    }
    sections.push(list)
    const { done, total, closed } = countChecklist(list)
    const percent = total ? Math.round((done / total) * 100) : 0
    const complete = total > 0 && done === total
    let label = complete ? labels.complete(total) : labels.progress(done, total, percent)
    if (closed && labels.closedOut) label = total ? `${label} · ${labels.closedOut(closed)}` : labels.closedOut(closed)
    setAttr(list, 'data-checklist-progress', label)
    setAttr(list, 'data-checklist-complete', complete ? '' : null)
    setVar(list, '--checklist-progress', `${percent}%`)
    setVar(list, '--checklist-done-label', JSON.stringify(labels.completed))

    // Numbered lists keep their order, so checked items aren't grouped at the
    // end and a divider would split them arbitrarily.
    const items = Array.from(list.children).filter((child) => child.matches(TASK_ITEM))
    const firstDone = list.tagName === 'UL' ? items.find(isChecked) : undefined
    // muya sorts a list when one of its items is toggled, so a file opened with
    // checked items mid-list gets no divider until then rather than a wrong one.
    const doneIndex = firstDone ? items.indexOf(firstDone) : -1
    const showDivider = doneIndex > 0 && items.slice(doneIndex).every(isChecked)
    for (const item of items) {
      setAttr(item, 'data-checklist-first-done', showDivider && item === firstDone ? '' : null)
    }
  })
  decorateColumns(sections)
}

export const clearChecklists = (container: Element): void => {
  container.querySelectorAll<HTMLElement>(TASK_LIST).forEach(clear)
}

/** Keep `container`'s checklists decorated as the document changes. Returns a stop function. */
export const observeChecklists = (container: Element, labels: () => ChecklistLabels): (() => void) => {
  let frame = 0
  const schedule = (): void => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      decorateChecklists(container, labels())
    })
  }
  const observer = new MutationObserver(schedule)
  observer.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
  schedule()
  return () => {
    observer.disconnect()
    if (frame) cancelAnimationFrame(frame)
    clearChecklists(container)
  }
}
