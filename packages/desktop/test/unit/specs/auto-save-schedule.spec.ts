import { describe, expect, it, vi } from 'vitest'
import {
  isValidSchedule,
  nextRunAfter,
  type AutoSaveSchedules
} from '@/util/autoSaveSchedule'
import {
  carryAutoSaveSchedule,
  createAutoSaveScheduler,
  type ScheduledTab
} from '@/util/autoSaveScheduler'

// Built with the local-time constructor so the expectations hold in any TZ.
// 2026-12-07 is a Monday.
const at = (day: number, hours: number, minutes = 0) => new Date(2026, 11, day, hours, minutes)

describe('nextRunAfter', () => {
  it('adds the interval to the reference time', () => {
    expect(nextRunAfter({ kind: 'interval', minutes: 15 }, at(7, 10))).toEqual(at(7, 10, 15))
  })

  it('fires later today when the daily time is still ahead', () => {
    expect(nextRunAfter({ kind: 'daily', time: '17:30' }, at(7, 9))).toEqual(at(7, 17, 30))
  })

  it('rolls to tomorrow once the daily time has passed, including exactly on it', () => {
    expect(nextRunAfter({ kind: 'daily', time: '09:00' }, at(7, 9))).toEqual(at(8, 9))
    expect(nextRunAfter({ kind: 'daily', time: '09:00' }, at(7, 12))).toEqual(at(8, 9))
  })

  it('crosses month and year boundaries', () => {
    expect(nextRunAfter({ kind: 'daily', time: '08:00' }, at(31, 23))).toEqual(
      new Date(2027, 0, 1, 8, 0)
    )
  })

  it('picks the next allowed weekday', () => {
    // Monday noon → Wednesday or Friday 09:00 → Wednesday.
    const schedule = { kind: 'weekly' as const, days: [3, 5], time: '09:00' }
    expect(nextRunAfter(schedule, at(7, 12))).toEqual(at(9, 9))
  })

  it('waits a full week when the only day is today and its time has passed', () => {
    const schedule = { kind: 'weekly' as const, days: [1], time: '09:00' }
    expect(nextRunAfter(schedule, at(7, 9, 1))).toEqual(at(14, 9))
  })

  it('returns null for an invalid schedule instead of looping', () => {
    expect(nextRunAfter({ kind: 'weekly', days: [], time: '09:00' }, at(7, 9))).toBeNull()
  })
})

describe('isValidSchedule', () => {
  it.each([
    [{ kind: 'interval', minutes: 5 }, true],
    [{ kind: 'interval', minutes: 0 }, false],
    [{ kind: 'interval', minutes: 2.5 }, false],
    [{ kind: 'daily', time: '23:59' }, true],
    [{ kind: 'daily', time: '24:00' }, false],
    [{ kind: 'daily', time: '9:00' }, false],
    [{ kind: 'weekly', days: [0, 6], time: '00:00' }, true],
    [{ kind: 'weekly', days: [7], time: '00:00' }, false],
    [{ kind: 'hourly' }, false],
    [null, false],
    ['daily', false]
  ])('%j → %s', (value, expected) => {
    expect(isValidSchedule(value)).toBe(expected)
  })
})

describe('createAutoSaveScheduler', () => {
  const setup = (tabs: ScheduledTab[], schedules: AutoSaveSchedules) => {
    const saveTab = vi.fn()
    const carrySchedule = vi.fn((from: string, to: string) => {
      const schedule = schedules[from]
      if (schedule) schedules[to] = schedule
      delete schedules[from]
    })
    const scheduler = createAutoSaveScheduler({
      getTabs: () => tabs,
      getSchedules: () => schedules,
      saveTab,
      carrySchedule
    })
    return { scheduler, saveTab, carrySchedule }
  }

  it('saves a dirty tab once its interval elapses, then re-arms', () => {
    const tab = { id: 't1', pathname: '/a.md', isSaved: false }
    const { scheduler, saveTab } = setup([tab], { '/a.md': { kind: 'interval', minutes: 10 } })

    scheduler.tick(at(7, 10))
    scheduler.tick(at(7, 10, 9))
    expect(saveTab).not.toHaveBeenCalled()

    scheduler.tick(at(7, 10, 10))
    expect(saveTab).toHaveBeenCalledWith('t1')
    expect(scheduler.nextDueAt('t1')).toEqual(at(7, 10, 20))
  })

  it('skips clean tabs but still moves to the next slot', () => {
    const tab = { id: 't1', pathname: '/a.md', isSaved: true }
    const { scheduler, saveTab } = setup([tab], { '/a.md': { kind: 'daily', time: '09:00' } })

    scheduler.tick(at(7, 8))
    scheduler.tick(at(7, 9))
    expect(saveTab).not.toHaveBeenCalled()
    expect(scheduler.nextDueAt('t1')).toEqual(at(8, 9))
  })

  it('saves once after waking past several missed slots', () => {
    const tab = { id: 't1', pathname: '/a.md', isSaved: false }
    const { scheduler, saveTab } = setup([tab], { '/a.md': { kind: 'daily', time: '09:00' } })

    scheduler.tick(at(7, 8))
    // The machine slept through Monday, Tuesday and Wednesday's 09:00.
    scheduler.tick(at(10, 14))
    expect(saveTab).toHaveBeenCalledTimes(1)
    expect(scheduler.nextDueAt('t1')).toEqual(at(11, 9))
  })

  it('ignores untitled tabs and tabs without a schedule', () => {
    const tabs = [
      { id: 'untitled', pathname: '', isSaved: false },
      { id: 'other', pathname: '/b.md', isSaved: false }
    ]
    const { scheduler, saveTab } = setup(tabs, { '/a.md': { kind: 'interval', minutes: 1 } })

    scheduler.tick(at(7, 10))
    scheduler.tick(at(7, 11))
    expect(saveTab).not.toHaveBeenCalled()
  })

  it('re-arms from now when the schedule is edited', () => {
    const tab = { id: 't1', pathname: '/a.md', isSaved: false }
    const schedules: AutoSaveSchedules = { '/a.md': { kind: 'interval', minutes: 60 } }
    const { scheduler, saveTab } = setup([tab], schedules)

    scheduler.tick(at(7, 10))
    schedules['/a.md'] = { kind: 'interval', minutes: 5 }
    scheduler.tick(at(7, 10, 2))
    expect(scheduler.nextDueAt('t1')).toEqual(at(7, 10, 7))
    expect(saveTab).not.toHaveBeenCalled()
  })

  it('carries the schedule over when the tab is renamed', () => {
    const tab = { id: 't1', pathname: '/a.md', isSaved: false }
    const { scheduler, carrySchedule } = setup([tab], {
      '/a.md': { kind: 'interval', minutes: 10 }
    })

    scheduler.tick(at(7, 10))
    tab.pathname = '/renamed.md'
    scheduler.tick(at(7, 10, 1))
    expect(carrySchedule).toHaveBeenCalledWith('/a.md', '/renamed.md')
    expect(scheduler.nextDueAt('t1')).not.toBeNull()
  })

  it('does not overwrite a schedule the new path already has', () => {
    const tab = { id: 't1', pathname: '/a.md', isSaved: false }
    const { scheduler, carrySchedule } = setup([tab], {
      '/a.md': { kind: 'interval', minutes: 10 },
      '/b.md': { kind: 'daily', time: '09:00' }
    })

    scheduler.tick(at(7, 8))
    tab.pathname = '/b.md'
    scheduler.tick(at(7, 8, 1))
    expect(carrySchedule).not.toHaveBeenCalled()
    expect(scheduler.nextDueAt('t1')).toEqual(at(7, 9))
  })

  it('forgets closed tabs', () => {
    const tabs = [{ id: 't1', pathname: '/a.md', isSaved: false }]
    const { scheduler } = setup(tabs, { '/a.md': { kind: 'interval', minutes: 10 } })

    scheduler.tick(at(7, 10))
    tabs.pop()
    scheduler.tick(at(7, 10, 1))
    expect(scheduler.nextDueAt('t1')).toBeNull()
  })
})

describe('carryAutoSaveSchedule', () => {
  const run = async(isFile: () => Promise<boolean>) => {
    const copy = vi.fn()
    const move = vi.fn()
    await carryAutoSaveSchedule('/a.md', '/b.md', { isFile, copy, move })
    return { copy, move }
  }

  it('copies after Save As, so the original keeps its schedule', async() => {
    const { copy, move } = await run(async() => true)
    expect(copy).toHaveBeenCalledWith('/a.md', '/b.md')
    expect(move).not.toHaveBeenCalled()
  })

  it('moves after a rename or move, when nothing is left at the old path', async() => {
    const { copy, move } = await run(async() => false)
    expect(move).toHaveBeenCalledWith('/a.md', '/b.md')
    expect(copy).not.toHaveBeenCalled()
  })

  it('copies when the check fails, rather than lose the schedule', async() => {
    const { copy, move } = await run(() => Promise.reject(new Error('ipc down')))
    expect(copy).toHaveBeenCalledWith('/a.md', '/b.md')
    expect(move).not.toHaveBeenCalled()
  })
})
