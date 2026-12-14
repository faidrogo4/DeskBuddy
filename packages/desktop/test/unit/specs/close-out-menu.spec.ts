import { describe, expect, it, vi } from 'vitest'

const { getChecklistColumnMenuItems, getCloseOutMenuItems } = await import(
  'main_renderer/contextMenu/editor/checklist'
)

const click = (item: Electron.MenuItemConstructorOptions, win: unknown) =>
  item.click?.({} as never, win as never, {} as never)

describe('close-out context menu items', () => {
  it('offers each command only when it would close something', () => {
    expect(getCloseOutMenuItems(null)).toEqual([])
    expect(getCloseOutMenuItems({ selectedOpen: 0, listOpen: 0, beforeToday: 0, columns: 0 })).toEqual([])
    expect(getCloseOutMenuItems({ selectedOpen: 0, listOpen: 3, beforeToday: 0, columns: 1 }).map((item) => item.label)).toEqual([
      'Close Out This List (3 open)'
    ])
    expect(getCloseOutMenuItems({ selectedOpen: 0, listOpen: 0, beforeToday: 12, columns: 0 }).map((item) => item.label)).toEqual([
      'Close Out Everything Before Today (12 open)'
    ])
  })

  it('offers closing the highlighted items first', () => {
    expect(
      getCloseOutMenuItems({ selectedOpen: 2, listOpen: 5, beforeToday: 0, columns: 1 }).map((item) => item.label)
    ).toEqual(['Close Out Selected Items (2 open)', 'Close Out This List (5 open)'])
  })

  it('tells the editor which command was picked', () => {
    const win = { webContents: { send: vi.fn() } }
    for (const item of getCloseOutMenuItems({ selectedOpen: 1, listOpen: 1, beforeToday: 2, columns: 1 })) click(item, win)
    expect(win.webContents.send.mock.calls).toEqual([
      ['mt::cm-close-out', 'selected'],
      ['mt::cm-close-out', 'list'],
      ['mt::cm-close-out', 'beforeToday']
    ])
  })
})

describe('checklist column context menu items', () => {
  const labels = (columns: number) =>
    getChecklistColumnMenuItems({ selectedOpen: 0, listOpen: 0, beforeToday: 0, columns }).map((item) => item.label)

  it('offers a new column on any checklist and the split only when there is more than one', () => {
    expect(getChecklistColumnMenuItems(null)).toEqual([])
    expect(labels(0)).toEqual([])
    expect(labels(1)).toEqual(['Add Checklist Column'])
    expect(labels(3)).toEqual([
      'Add Checklist Column',
      'Break Out This Checklist',
      'Break Out All 3 Checklists'
    ])
  })

  it('tells the editor which command was picked', () => {
    const win = { webContents: { send: vi.fn() } }
    for (const item of getChecklistColumnMenuItems({ selectedOpen: 0, listOpen: 0, beforeToday: 0, columns: 2 })) click(item, win)
    expect(win.webContents.send.mock.calls).toEqual([
      ['mt::cm-checklist-columns', 'add'],
      ['mt::cm-checklist-columns', 'breakOut'],
      ['mt::cm-checklist-columns', 'breakOutAll']
    ])
  })
})
