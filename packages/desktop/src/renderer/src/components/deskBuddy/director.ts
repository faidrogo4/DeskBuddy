import type { Bounds, BuddyBrain, Gesture, Point, SoundKind, Step } from './brain'
import type { BuddyEvent, Commentator, FileInfo, Reaction } from './commentary/types'
import { isReadable, isBlockShown, type ReadResult, type ViewArea } from './reader'
import type { ChecklistChange } from './watch'

// Turns what the user does in the app into buddy performances: it builds the
// event, asks the commentator what to do about it, and choreographs the answer
// (run over to the target, point, highlight it, talk). The commentator only
// ever sees plain data, so swapping it for a language model changes nothing
// here.

const GESTURE_MS: Record<Gesture, number> = {
  point: 2600,
  cheer: 1600,
  shrug: 1500,
  think: 1800,
  wave: 1400
}

const GESTURE_SOUND: Partial<Record<Gesture, SoundKind>> = {
  point: 'pop',
  cheer: 'giggle',
  shrug: 'huff',
  wave: 'pop'
}

/** How long after a file opens the buddy looks at what's on screen, in ms. */
const GLANCE_DELAY = 1300
/** Checks closer together than this (ms) build a streak. */
const STREAK_WINDOW = 20_000
const SWITCH_WINDOW = 30_000
/** Don't bother running over for less than this many px. */
const MIN_MOVE = 24

export interface Spot extends Point {
  /** The point the buddy faces and points at. */
  toward: Point
}

/**
 * Where the buddy should stand to point at `rect`: beside it at the height of
 * its first line, on the right when there's room (away from checkboxes, which
 * sit on the left), else on the left. With an `area`, it points at the part of
 * the rect that shows in it, never at a part scrolled out of view.
 */
export const standBeside = (
  rect: { left: number; right: number; top: number; height: number },
  size: { width: number; height: number },
  bounds: Bounds,
  area?: ViewArea
): Spot => {
  const gap = 12
  const half = size.width / 2
  // The pointing arm is drawn in sprite row 6 of 14, ~30 px above the feet.
  const armAboveFeet = size.height * (7.5 / 14)
  const top = area ? Math.max(rect.top, area.top) : rect.top
  const bottom = area ? Math.min(rect.top + rect.height, area.bottom) : rect.top + rect.height
  const pointY = top + Math.max(0, Math.min((bottom - top) / 2, 12))
  const y = pointY + armAboveFeet
  const right = rect.right + gap + half
  if (right + half <= bounds.right) return { x: right, y, toward: { x: rect.right, y: pointY } }
  const left = rect.left - gap - half
  if (left - half >= bounds.left) return { x: left, y, toward: { x: rect.left, y: pointY } }
  return { x: bounds.right - half, y, toward: { x: rect.right, y: pointY } }
}

/** Targets that are a line of text, which must be readable rather than merely on screen. */
const isTextTarget = (target: Reaction['target']): boolean =>
  target?.kind === 'checklistItem' || target?.kind === 'heading'

export interface DirectorOptions {
  brain: BuddyBrain
  commentator: Commentator
  /** On-screen sprite size in px. */
  size: { width: number; height: number }
  bounds: () => Bounds
  /** Reads the document in the active pane; null when it can't be read (source mode, no file). */
  readActive: () => ReadResult | null
  /** Draws attention to `element` for `ms`. */
  highlight: (element: Element, ms: number) => void
  /** Whether the buddy should react at all right now (shown, commentary on). */
  enabled: () => boolean
  /** True while the user is busy (typing): the unprompted look at a new file is skipped. */
  busy?: () => boolean
  now?: () => number
  later?: (fn: () => void, ms: number) => () => void
}

export class Director {
  private current: FileInfo | null = null
  private readonly visited = new Set<string>()
  private switches: number[] = []
  private checks: number[] = []
  /** Bumped by every event, so a slow reaction to an older one is dropped. */
  private seq = 0
  private cancelGlance: (() => void) | null = null
  private readonly now: () => number
  private readonly later: (fn: () => void, ms: number) => () => void

  constructor(private readonly options: DirectorOptions) {
    this.now = options.now ?? (() => performance.now())
    this.later =
      options.later ??
      ((fn, ms) => {
        const timer = setTimeout(fn, ms)
        return () => clearTimeout(timer)
      })
  }

  /** The file shown when the buddy starts watching: noted without comment. */
  startWith(file: FileInfo | null): void {
    this.current = file
    if (file) this.visited.add(file.id)
  }

  fileOpened(file: FileInfo | null): void {
    if (file?.id === this.current?.id) return
    this.cancelGlance?.()
    this.cancelGlance = null
    const previous = this.current
    this.current = file
    if (!file) return
    const returning = this.visited.has(file.id)
    this.visited.add(file.id)
    const now = this.now()
    this.switches = [...this.switches.filter((t) => now - t < SWITCH_WINDOW), now]
    if (!this.options.enabled()) return

    this.respond({
      type: 'fileOpened',
      file,
      previous,
      returning,
      recentSwitches: this.switches.length
    })
    this.cancelGlance = this.later(() => {
      this.cancelGlance = null
      if (this.current?.id !== file.id || !this.options.enabled() || this.options.busy?.()) return
      const read = this.options.readActive()
      if (read) this.respond({ type: 'fileGlance', file, snapshot: read.snapshot }, read)
    }, GLANCE_DELAY)
  }

  checklistChanged(change: ChecklistChange): void {
    const file = this.current
    if (!file || !this.options.enabled()) return
    const read = this.options.readActive()
    if (!read) return

    // Items are matched by text, and a daily log repeats the same item day
    // after day: prefer the one on screen, which is the one just clicked.
    const first = change.items[0]
    const matches: { list: number; item: number; visible: boolean }[] = []
    read.snapshot.checklists.forEach((checklist, list) => {
      checklist.items.forEach((entry, item) => {
        if (entry.text === first && entry.checked === change.checked) {
          matches.push({ list, item, visible: entry.visible !== false })
        }
      })
    })
    const match = matches.find((entry) => entry.visible) ?? matches[0]
    const checklist = match && read.snapshot.checklists[match.list]
    if (!match || !checklist) return
    const { list, item } = match
    const unchecked = checklist.items.filter((entry) => !entry.checked)

    const now = this.now()
    this.checks = change.checked
      ? [...this.checks.filter((t) => now - t < STREAK_WINDOW), now]
      : []
    this.respond(
      {
        type: 'checklistToggled',
        file,
        checked: change.checked,
        items: change.items,
        list,
        item,
        done: checklist.done,
        total: checklist.total,
        remaining: unchecked.map((entry) => entry.text),
        remainingInView: unchecked.filter((entry) => entry.visible !== false).map((entry) => entry.text),
        inView: match.visible,
        streak: this.checks.length
      },
      read
    )
  }

  dispose(): void {
    this.cancelGlance?.()
    this.cancelGlance = null
    this.seq++
  }

  private respond(event: BuddyEvent, read?: ReadResult): void {
    const seq = ++this.seq
    Promise.resolve()
      .then(() => this.options.commentator.react(event))
      .then((reaction) => {
        if (seq === this.seq && reaction && this.options.enabled()) this.perform(reaction, read ?? null)
      })
      .catch((err: unknown) => console.warn('Desk buddy commentator failed:', err))
  }

  private perform(reaction: Reaction, read: ReadResult | null): void {
    const { brain, size, bounds, highlight } = this.options
    const steps: Step[] = []
    if (reaction.prop !== undefined) {
      steps.push({ do: 'wear', prop: reaction.prop?.kind ?? null, ms: reaction.prop?.ms })
    }
    const gesture = reaction.gesture
    const ms = gesture ? GESTURE_MS[gesture] : 0
    const gestureSteps = (toward?: Point): Step[] => {
      if (!gesture) return toward ? [{ do: 'face', toward }] : []
      const sound = GESTURE_SOUND[gesture]
      return [
        ...(sound ? [{ do: 'sound', sound } as const] : []),
        { do: 'gesture', gesture, ms, toward }
      ]
    }

    const target = reaction.target && read ? read.resolve(reaction.target) : null
    // Checked again now, against where the document shows (not the whole
    // window, which includes the tab bar): the buddy only walks to and points
    // at what the user can see.
    const area = read?.area()
    const onScreen =
      !!target &&
      !!area &&
      (isTextTarget(reaction.target) ? isReadable(target.anchor, area) : isBlockShown(target.element, area))
    if (target && area && onScreen) {
      const spot = standBeside(target.anchor.getBoundingClientRect(), size, bounds(), area)
      if (Math.hypot(spot.x - brain.x, spot.y - brain.y) > MIN_MOVE) steps.push({ do: 'goto', to: spot })
      if (reaction.say) steps.push({ do: 'say', text: reaction.say })
      steps.push({ do: 'cue', fn: () => highlight(target.element, Math.max(ms, 1500)) })
      steps.push(...gestureSteps(spot.toward))
    } else {
      if (reaction.say) steps.push({ do: 'say', text: reaction.say })
      steps.push(...gestureSteps())
    }
    brain.perform(steps, this.now())
  }
}
