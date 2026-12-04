import { describe, expect, it, vi } from 'vitest'

const { getCloseOutMenuItems } = await import('main_renderer/contextMenu/editor/checklist')

const click = (item: Electron.MenuItemConstructorOptions, win: unknown) =>
  item.click?.({} as never, win as never, {} as never)

describe('close-out context menu items', () => {
  it('offers each command only when it would close something', () => {
    expect(getCloseOutMenuItems(null)).toEqual([])
    expect(getCloseOutMenuItems({ listOpen: 0, beforeToday: 0 })).toEqual([])
    expect(getCloseOutMenuItems({ listOpen: 3, beforeToday: 0 }).map((item) => item.label)).toEqual([
      'Close Out This List (3 open)'
    ])
    expect(getCloseOutMenuItems({ listOpen: 0, beforeToday: 12 }).map((item) => item.label)).toEqual([
      'Close Out Everything Before Today (12 open)'
    ])
  })

  it('tells the editor which command was picked', () => {
    const win = { webContents: { send: vi.fn() } }
    for (const item of getCloseOutMenuItems({ listOpen: 1, beforeToday: 2 })) click(item, win)
    expect(win.webContents.send.mock.calls).toEqual([
      ['mt::cm-close-out', 'list'],
      ['mt::cm-close-out', 'beforeToday']
    ])
  })
})
