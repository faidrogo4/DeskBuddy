import {
  isValidSchedule,
  nextRunAfter,
  scheduleSignature,
  type AutoSaveSchedule,
  type AutoSaveSchedules
} from './autoSaveSchedule'

export interface ScheduledTab {
  id: string
  pathname: string
  isSaved: boolean
}

export interface AutoSaveSchedulerDeps {
  getTabs: () => ScheduledTab[]
  getSchedules: () => AutoSaveSchedules
  saveTab: (id: string) => void
  /** A tab's path changed from `from` to `to`; see `carryAutoSaveSchedule`. */
  carrySchedule: (from: string, to: string) => void
}

export interface CarryScheduleDeps {
  isFile: (pathname: string) => Promise<boolean>
  copy: (from: string, to: string) => void
  move: (from: string, to: string) => void
}

/**
 * Save As leaves the original file on disk, so it keeps its schedule and the
 * new file gets a copy. A rename or move leaves nothing at the old path, so
 * the schedule moves. If the check fails, copy: a leftover entry for a missing
 * path is harmless, a lost schedule is not.
 */
export const carryAutoSaveSchedule = async(
  from: string,
  to: string,
  deps: CarryScheduleDeps
): Promise<void> => {
  const originalStillThere = await deps.isFile(from).catch(() => true)
  if (originalStillThere) deps.copy(from, to)
  else deps.move(from, to)
}

interface TrackedTab {
  pathname: string
  signature: string | null
  dueAt: number | null
}

/**
 * Drives per-file scheduled autosave from a periodic `tick`. Comparing wall-clock
 * time on every tick, rather than arming one long timer per schedule, keeps
 * daily and weekly saves on time across sleep and clock changes: a tick after
 * waking sees the due time has passed, saves once, and moves to the next slot.
 */
export const createAutoSaveScheduler = (deps: AutoSaveSchedulerDeps) => {
  const tracked = new Map<string, TrackedTab>()

  const tick = (now: Date): void => {
    const schedules = deps.getSchedules()
    const openIds = new Set<string>()

    for (const tab of deps.getTabs()) {
      openIds.add(tab.id)
      const previous = tracked.get(tab.id)
      let schedule: AutoSaveSchedule | undefined = schedules[tab.pathname]

      // A rename or Save As changes the tab's pathname; the schedule follows the
      // tab unless the new path already has one of its own.
      if (
        previous &&
        tab.pathname &&
        previous.pathname &&
        previous.pathname !== tab.pathname &&
        !schedule &&
        schedules[previous.pathname]
      ) {
        schedule = schedules[previous.pathname]
        deps.carrySchedule(previous.pathname, tab.pathname)
      }

      if (!tab.pathname || !schedule || !isValidSchedule(schedule)) {
        tracked.set(tab.id, { pathname: tab.pathname, signature: null, dueAt: null })
        continue
      }

      const signature = scheduleSignature(schedule)
      if (
        !previous ||
        previous.dueAt === null ||
        previous.signature !== signature ||
        previous.pathname !== tab.pathname
      ) {
        tracked.set(tab.id, {
          pathname: tab.pathname,
          signature,
          dueAt: nextRunAfter(schedule, now)?.getTime() ?? null
        })
        continue
      }

      if (now.getTime() >= previous.dueAt) {
        if (!tab.isSaved) deps.saveTab(tab.id)
        previous.dueAt = nextRunAfter(schedule, now)?.getTime() ?? null
      }
    }

    for (const id of tracked.keys()) {
      if (!openIds.has(id)) tracked.delete(id)
    }
  }

  const nextDueAt = (tabId: string): Date | null => {
    const dueAt = tracked.get(tabId)?.dueAt
    return typeof dueAt === 'number' ? new Date(dueAt) : null
  }

  return { tick, nextDueAt }
}
