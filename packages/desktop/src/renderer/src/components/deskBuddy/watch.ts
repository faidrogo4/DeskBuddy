import type { ChecklistItemInfo } from './commentary/types'
import { findActiveEditor, readChecklistItems } from './reader'

export interface ChecklistChange {
  /** True when items were checked off, false when unchecked. */
  checked: boolean
  /** Text of each item that changed. */
  items: string[]
}

const tally = (items: ChecklistItemInfo[], checked: boolean): Map<string, number> => {
  const counts = new Map<string, number>()
  for (const item of items) {
    if (item.checked === checked) counts.set(item.text, (counts.get(item.text) ?? 0) + 1)
  }
  return counts
}

/**
 * The items checked or unchecked between two readings of a document, or null
 * when the change was anything else. Items are matched by text, not position,
 * because muya moves checked items to the end of their list; so any edit that
 * adds, removes or retypes an item is not a toggle, nor is a mix of checks and
 * unchecks (which only a reload or undo of several steps produces).
 */
export const diffChecklistItems = (
  before: ChecklistItemInfo[],
  after: ChecklistItemInfo[]
): ChecklistChange | null => {
  if (before.length !== after.length) return null
  const sortedTexts = (items: ChecklistItemInfo[]): string =>
    JSON.stringify(items.map((item) => item.text).sort())
  if (sortedTexts(before) !== sortedTexts(after)) return null

  const newly = (checked: boolean): string[] => {
    const was = tally(before, checked)
    const now = tally(after, checked)
    const texts: string[] = []
    for (const [text, count] of now) {
      for (let i = was.get(text) ?? 0; i < count; i++) texts.push(text)
    }
    return texts
  }
  const checked = newly(true)
  const unchecked = newly(false)
  if (checked.length && !unchecked.length) return { checked: true, items: checked }
  if (unchecked.length && !checked.length) return { checked: false, items: unchecked }
  return null
}

/** How long after a file switch the editor is left to finish rendering before changes count. */
const SETTLE_MS = 600
const DEBOUNCE_MS = 120

/**
 * Watches the active editor for checklist items being checked or unchecked.
 * Everything else that changes the document just moves the baseline along.
 */
export class ChecklistWatcher {
  private observer: MutationObserver | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private baseline: { fileId: string; items: ChecklistItemInfo[] } | null = null
  private settleUntil = 0

  constructor(
    private readonly container: Element,
    private readonly activeFileId: () => string | null,
    private readonly onChange: (change: ChecklistChange, fileId: string) => void
  ) {}

  start(): void {
    this.observer = new MutationObserver(() => {
      if (this.timer) clearTimeout(this.timer)
      this.timer = setTimeout(() => this.check(), DEBOUNCE_MS)
    })
    this.observer.observe(this.container, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class']
    })
    this.check()
  }

  stop(): void {
    this.observer?.disconnect()
    this.observer = null
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  /** Call when another file is shown: its first readings become the new baseline. */
  fileSwitched(): void {
    this.settleUntil = Date.now() + SETTLE_MS
  }

  private check(): void {
    this.timer = null
    const fileId = this.activeFileId()
    const root = findActiveEditor()
    if (!fileId || !root) {
      this.baseline = null
      return
    }
    const items = readChecklistItems(root)
    const previous = this.baseline
    this.baseline = { fileId, items }
    if (!previous || previous.fileId !== fileId || Date.now() < this.settleUntil) return
    const change = diffChecklistItems(previous.items, items)
    if (change) this.onChange(change, fileId)
  }
}
