import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

// The store graph reads `window.path.sep` at module load (`@/config`).
vi.hoisted(() => {
  const w = globalThis as unknown as { window?: { path?: { sep: string } } }
  w.window ??= {}
  w.window.path ??= { sep: '/' }
})

import { usePreferencesStore } from '@/store/preferences'

const win = window as unknown as {
  electron?: { ipcRenderer: { on: Mock; send: Mock; invoke: Mock } }
}

// IPC structured-clones every argument and throws on a Vue proxy, as Electron does.
const send = vi.fn((_channel: string, ...args: unknown[]) => {
  structuredClone(args)
})

const lastSent = (channel: string): unknown =>
  send.mock.calls.filter(([sent]) => sent === channel).at(-1)?.[1]

describe('preferences store IPC writes', () => {
  beforeEach(() => {
    send.mockClear()
    win.electron = {
      ipcRenderer: { on: vi.fn(), send, invoke: vi.fn(() => Promise.resolve(false)) }
    }
    setActivePinia(createPinia())
  })

  it('saves every per-file autosave schedule, not only the first', () => {
    const store = usePreferencesStore()
    store.SET_AUTO_SAVE_SCHEDULE('/notes/a.md', { kind: 'interval', minutes: 5 })
    store.SET_AUTO_SAVE_SCHEDULE('/notes/b.md', { kind: 'weekly', days: [1, 3], time: '09:00' })
    store.MOVE_AUTO_SAVE_SCHEDULE('/notes/a.md', '/notes/renamed.md')
    store.SET_AUTO_SAVE_SCHEDULE('/notes/c.md', { kind: 'daily', time: '18:30' })

    expect(lastSent('mt::set-user-data')).toEqual({
      autoSaveSchedules: {
        '/notes/b.md': { kind: 'weekly', days: [1, 3], time: '09:00' },
        '/notes/renamed.md': { kind: 'interval', minutes: 5 },
        '/notes/c.md': { kind: 'daily', time: '18:30' }
      }
    })
  })

  it('copies a schedule and keeps the original', () => {
    const store = usePreferencesStore()
    store.SET_AUTO_SAVE_SCHEDULE('/notes/a.md', { kind: 'interval', minutes: 5 })
    store.COPY_AUTO_SAVE_SCHEDULE('/notes/a.md', '/notes/copy.md')

    expect(lastSent('mt::set-user-data')).toEqual({
      autoSaveSchedules: {
        '/notes/a.md': { kind: 'interval', minutes: 5 },
        '/notes/copy.md': { kind: 'interval', minutes: 5 }
      }
    })
  })

  it('saves a preference built from the store state it replaces', () => {
    const store = usePreferencesStore()
    store.SET_SINGLE_PREFERENCE({ type: 'themeCustomizations', value: { dark: { accentColor: '#111111' } } })
    store.SET_SINGLE_PREFERENCE({
      type: 'themeCustomizations',
      value: { ...store.themeCustomizations, light: { accentColor: '#222222' } }
    })

    expect(lastSent('mt::set-user-preference')).toEqual({
      themeCustomizations: { dark: { accentColor: '#111111' }, light: { accentColor: '#222222' } }
    })
  })
})
