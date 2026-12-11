import { watch } from 'vue'
import { useEditorStore } from '@/store/editor'
import { usePreferencesStore } from '@/store/preferences'
import { carryAutoSaveSchedule, createAutoSaveScheduler } from '@/util/autoSaveScheduler'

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
    carrySchedule: (from, to) => {
      carryAutoSaveSchedule(from, to, {
        isFile: (pathname) => window.fileUtils.isFile(pathname),
        copy: (a, b) => preferencesStore.COPY_AUTO_SAVE_SCHEDULE(a, b),
        move: (a, b) => preferencesStore.MOVE_AUTO_SAVE_SCHEDULE(a, b)
      }).catch((error: unknown) => console.error('[autosave] could not carry the schedule:', error))
    }
  })
  scheduler.tick(new Date())
  handle = setInterval(() => scheduler?.tick(new Date()), TICK_MS)
  // Follow a Save As or rename straight away, so the tab's schedule icon
  // doesn't vanish until the next tick.
  watch(
    () => editorStore.tabs.map((tab) => tab.pathname).join('\0'),
    () => scheduler?.tick(new Date())
  )
}

// Re-reads schedules immediately so an edit made in the dialog shows its
// next run without waiting for the next tick.
export const refreshAutoSaveScheduler = (): void => {
  scheduler?.tick(new Date())
}

export const nextScheduledSave = (tabId: string): Date | null =>
  scheduler?.nextDueAt(tabId) ?? null
