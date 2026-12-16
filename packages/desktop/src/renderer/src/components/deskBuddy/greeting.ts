import type { Bounds, BuddyBrain, Step } from './brain'
import { standBeside } from './director'
import { findActiveEditor, isReadable, itemTextElement, readableText, viewArea, type ViewArea } from './reader'
import { clip } from './commentary/scripted'
import { scanRendered } from '@/components/editorWithTabs/closeOut'
import {
  focusItemIndexes,
  scanMarkdown,
  summarizeItems,
  toDay,
  type Day,
  type ItemSummary
} from '@/util/checklistDays'

// The buddy's hello at launch: how much is open today across the tabs, then a
// walk to the first few of those items in the file on screen. Lines are
// English only, like the rest of the buddy's commentary.

/** Items the buddy walks to; the rest are counted in the wrap-up. */
const MAX_STOPS = 3
const POINT_MS = 2200
/** Time for a smooth scroll to settle before the buddy runs over. */
const SCROLL_MS = 450
/** Extra looks, this far apart, for a long scroll still under way. */
const SCROLL_RETRY_MS = 300
const SCROLL_RETRIES = 3
/** Time for another tab to render after switching to it. */
const SWITCH_MS = 900

export interface TabInfo {
  id: string
  name: string
  markdown: string
}

export interface TabCount {
  id: string
  name: string
  /** Open items worth starting the day with (see focusItemIndexes). */
  focus: number
  /** Whether the file has a section dated today. */
  today: boolean
  /** Open items under headings dated before today. */
  leftover: number
  /** Every checklist item, done and closed ones included. */
  total: number
}

export const countTab = (tab: TabInfo, today: Day): TabCount => {
  const items = summarizeItems(scanMarkdown(tab.markdown), today)
  return {
    id: tab.id,
    name: tab.name,
    focus: focusItemIndexes(items).length,
    today: items.some((item) => item.day === 'today'),
    leftover: items.filter((item) => item.status === 'open' && item.day === 'past').length,
    total: items.length
  }
}

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

const salutation = (hour: number): string =>
  hour < 5 ? 'Hey, night owl' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

export interface GreetingLines {
  hello: string
  /** One line per item the buddy walks to. */
  stops: string[]
  /** Said after the walk: what's left elsewhere. */
  wrapUp: string[]
}

/**
 * What the buddy says. `active` is the tab it will walk through (after any
 * switch), with the text of its focus items in order; `tabs` counts every tab,
 * the active one included.
 */
export const greetingLines = (
  hour: number,
  tabs: TabCount[],
  active: { id: string; texts: string[] } | null
): GreetingLines => {
  const hi = salutation(hour)
  const focus = tabs.reduce((sum, tab) => sum + tab.focus, 0)
  const leftover = tabs.reduce((sum, tab) => sum + tab.leftover, 0)
  const anyToday = tabs.some((tab) => tab.today)
  const wrapUp: string[] = []

  const leftoverLine = (): void => {
    if (!leftover) return
    const [only, ...others] = tabs.filter((tab) => tab.leftover)
    const where = only && !others.length ? ` in ${only.name}` : ''
    wrapUp.push(
      `${plural(leftover, 'item is', 'items are')} still open from earlier days${where}. Right-click in the file to close them out.`
    )
  }

  if (!focus || !active?.texts.length) {
    const hello = focus
      ? `${hi}! ${plural(focus, 'thing is', 'things are')} open across your tabs.`
      : anyToday || leftover
        ? `${hi}! Nothing open for today yet.`
        : `${hi}! Nothing open in your tabs. Clean slate!`
    leftoverLine()
    return { hello, stops: [], wrapUp }
  }

  const here = tabs.find((tab) => tab.id === active.id)
  const elsewhere = tabs.filter((tab) => tab.id !== active.id && tab.focus)
  const forToday = here?.today ? 'for today' : 'to do'
  const hello =
    elsewhere.length > 0
      ? `${hi}! ${plural(focus, 'thing', 'things')} ${forToday} across your tabs. Here's where to start.`
      : `${hi}! ${plural(focus, 'thing', 'things')} ${forToday}. Here's where to start.`

  const shown = active.texts.slice(0, MAX_STOPS)
  const stops = shown.map((text, index) => {
    const item = `“${clip(text)}”`
    if (shown.length === 1) return `Just ${item}.`
    if (index === 0) return `First up: ${item}.`
    return index === shown.length - 1 ? `And ${item}.` : `Then ${item}.`
  })

  const rest = active.texts.length - shown.length
  const more: string[] = []
  if (rest > 0) more.push(`${rest} more here`)
  const [other] = elsewhere
  if (other && elsewhere.length === 1) {
    more.push(`${other.focus} in ${other.name}`)
  } else if (elsewhere.length > 1) {
    const count = elsewhere.reduce((sum, tab) => sum + tab.focus, 0)
    more.push(`${count} more in ${elsewhere.length} other tabs`)
  }
  if (more.length) wrapUp.push(`Plus ${more.join(', and ')}.`)
  leftoverLine()
  return { hello, stops, wrapUp }
}

export interface GreetingHost {
  brain: BuddyBrain
  size: { width: number; height: number }
  bounds: () => Bounds
  highlight: (element: Element, ms: number) => void
  /** Whether the buddy may still talk (shown, commentary on, nothing else going on). */
  enabled: () => boolean
  tabs: () => TabInfo[]
  activeId: () => string | null
  /** Shows another tab, or returns false when it can't (split view). */
  switchTo: (id: string) => boolean
  now?: () => Date
}

/** Where the document on screen shows, or null when it can't be read. */
const currentArea = (): ViewArea | null => {
  const root = findActiveEditor()
  return root ? viewArea(root) : null
}

/** Whether the user can read `item` right now: in the editor, not under the tab bar or scrolled away. */
const inView = (item: Element): boolean => {
  const area = currentArea()
  return !!area && isReadable(itemTextElement(item), area)
}

/** The focus items of the document on screen, in order. */
const readFocusItems = (today: Day): Element[] => {
  const root = findActiveEditor()
  if (!root) return []
  const { parts, items } = scanRendered(root)
  const summaries: ItemSummary[] = summarizeItems(parts, today)
  return focusItemIndexes(summaries)
    .map((index) => items[index])
    .filter((item): item is Element => !!item)
}

/**
 * Greets the user with today's open items. Each step ends in a cue for the
 * next, so anything that interrupts the buddy (a drag, a reaction to an edit)
 * ends the greeting there.
 */
export const greetWithToday = (host: GreetingHost): void => {
  if (!host.enabled()) return
  const date = host.now?.() ?? new Date()
  const today = toDay(date)
  const tabs = host.tabs()
  const counts = tabs.map((tab) => countTab(tab, today))
  // Files without checklists get only the usual hello.
  if (!counts.some((tab) => tab.total)) return
  let activeId = host.activeId()

  const current = counts.find((tab) => tab.id === activeId)
  const target = current?.focus ? null : counts.find((tab) => tab.focus > 0)
  const switchedTo = target && host.switchTo(target.id) ? target : null
  if (switchedTo) activeId = switchedTo.id

  // A pending step goes ahead only if nothing else took over in the meantime:
  // another performance (a reaction to the user) or a tab the user picked.
  const stillGreeting = (): boolean =>
    host.enabled() && !host.brain.performing && host.activeId() === activeId
  const later = (fn: () => void, ms: number): Step => ({
    do: 'cue',
    fn: () => setTimeout(() => stillGreeting() && fn(), ms)
  })

  const walk = (): void => {
    const items = readFocusItems(today)
    const texts = items.map((item) => readableText(itemTextElement(item)))
    const lines = greetingLines(date.getHours(), counts, activeId ? { id: activeId, texts } : null)
    const steps: Step[] = [{ do: 'gesture', gesture: 'wave', ms: 1200 }, { do: 'say', text: lines.hello }]
    steps.push({ do: 'wait', ms: 2400 })
    steps.push(later(() => stop(items, lines, 0), 0))
    host.brain.perform(steps, performance.now())
  }

  const stop = (items: Element[], lines: GreetingLines, index: number): void => {
    const item = items[index]
    const line = lines.stops[index]
    if (!item || !line) {
      wrap(lines)
      return
    }
    const next = (): void => stop(items, lines, index + 1)
    if (inView(item)) {
      point(item, line, next)
      return
    }
    // Bring the item into view first. The buddy only names it once the user
    // can see it; if it still isn't in view, it's skipped rather than talked
    // about off screen.
    item.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const look = (retries: number): void => {
      if (inView(item)) point(item, line, next)
      else if (retries > 0) host.brain.perform([later(() => look(retries - 1), SCROLL_RETRY_MS)], performance.now())
      else next()
    }
    host.brain.perform([later(() => look(SCROLL_RETRIES), SCROLL_MS)], performance.now())
  }

  const point = (item: Element, line: string, next: () => void): void => {
    const spot = standBeside(
      itemTextElement(item).getBoundingClientRect(),
      host.size,
      host.bounds(),
      currentArea() ?? undefined
    )
    host.brain.perform(
      [
        { do: 'goto', to: spot },
        { do: 'say', text: line },
        { do: 'cue', fn: () => host.highlight(item, POINT_MS) },
        { do: 'sound', sound: 'pop' },
        { do: 'gesture', gesture: 'point', ms: POINT_MS, toward: spot.toward },
        later(next, 0)
      ],
      performance.now()
    )
  }

  const wrap = (lines: GreetingLines): void => {
    if (!lines.wrapUp.length) return
    const steps: Step[] = []
    lines.wrapUp.forEach((text, index) => {
      if (index) steps.push({ do: 'wait', ms: 3200 })
      steps.push({ do: 'say', text })
    })
    host.brain.perform(steps, performance.now())
  }

  if (switchedTo) {
    host.brain.perform(
      [{ do: 'say', text: `Hopping over to ${switchedTo.name}…` }, later(walk, SWITCH_MS)],
      performance.now()
    )
  } else {
    walk()
  }
}
