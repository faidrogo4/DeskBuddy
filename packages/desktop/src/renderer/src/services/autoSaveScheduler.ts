import { useEditorStore } from '@/store/editor'
import { usePreferencesStore } from '@/store/preferences'
import { createAutoSaveScheduler } from '@/util/autoSaveScheduler'

// Short enough that a daily/weekly save lands within seconds of its minute,
// cheap enough to run in every window: one pass over the open tabs.
const TICK_MS = 15_000

let scheduler: ReturnType<typeof createAutoSaveScheduler> | null = null
let handle: ReturnType<typeof setInterval> | null = null

export const startAutoSaveScheduler = (): void => {
  if (handle) return
  const editorStore = useEditorStore()
  const preferencesStore = usePreferencesStore()

  scheduler = createAutoSaveScheduler({
    getTabs: () => editorStore.tabs,
    getSchedules: () => preferencesStore.autoSaveSchedules ?? {},
    saveTab: (id) => editorStore.SAVE_TAB_IN_BACKGROUND(id),
    moveSchedule: (from, to) => preferencesStore.MOVE_AUTO_SAVE_SCHEDULE(from, to)
  })
  scheduler.tick(new Date())
  handle = setInterval(() => scheduler?.tick(new Date()), TICK_MS)
}

// Re-reads schedules immediately so an edit made in the dialog shows its
// next run without waiting for the next tick.
export const refreshAutoSaveScheduler = (): void => {
  scheduler?.tick(new Date())
}

export const nextScheduledSave = (tabId: string): Date | null =>
  scheduler?.nextDueAt(tabId) ?? null
