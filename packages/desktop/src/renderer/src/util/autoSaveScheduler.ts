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
  moveSchedule: (from: string, to: string) => void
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
      // tab unless the new path already has one of its own. After Save As the
      // original file still exists but no longer has a schedule; this is the
      // documented behaviour (docs/end-user/BASICS.md, "Scheduled autosave").
      if (
        previous &&
        tab.pathname &&
        previous.pathname &&
        previous.pathname !== tab.pathname &&
        !schedule &&
        schedules[previous.pathname]
      ) {
        schedule = schedules[previous.pathname]
        deps.moveSchedule(previous.pathname, tab.pathname)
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
