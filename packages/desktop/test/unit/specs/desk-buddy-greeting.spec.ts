import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { countTab, greetingLines, greetWithToday, type GreetingHost, type TabCount } from '@/components/deskBuddy/greeting'
import { readChecklistItems } from '@/components/deskBuddy/reader'

const today = { year: 2026, month: 12, day: 4 }

const tab = (id: string, focus: number, extra: Partial<TabCount> = {}): TabCount => ({
  id,
  name: `${id}.md`,
  focus,
  today: false,
  leftover: 0,
  total: focus,
  ...extra
})

describe('countTab', () => {
  it("counts today's open items, leftovers and everything", () => {
    const markdown = '## Dec 3\n- [ ] old\n- [-] dropped\n## Dec 4\n- [ ] new\n- [x] done\n'
    expect(countTab({ id: 'log', name: 'log.md', markdown }, today)).toEqual({
      id: 'log',
      name: 'log.md',
      focus: 1,
      today: true,
      leftover: 1,
      total: 4
    })
  })
})

describe('greetingLines', () => {
  it('walks through the first three items and counts the rest', () => {
    const lines = greetingLines(9, [tab('log', 5, { today: true }), tab('work', 2)], {
      id: 'log',
      texts: ['one', 'two', 'three', 'four', 'five']
    })
    expect(lines.hello).toBe("Good morning! 7 things for today across your tabs. Here's where to start.")
    expect(lines.stops).toEqual(['First up: “one”.', 'Then “two”.', 'And “three”.'])
    expect(lines.wrapUp).toEqual(['Plus 2 more here, and 2 in work.md.'])
  })

  it('says “just” for a single item and mentions leftovers', () => {
    const lines = greetingLines(15, [tab('log', 1, { leftover: 12 })], { id: 'log', texts: ['call the bank'] })
    expect(lines.hello).toBe("Good afternoon! 1 thing to do. Here's where to start.")
    expect(lines.stops).toEqual(['Just “call the bank”.'])
    expect(lines.wrapUp).toEqual([
      '12 items are still open from earlier days in log.md. Right-click in the file to close them out.'
    ])
  })

  it('has nothing to walk to when everything is done', () => {
    const lines = greetingLines(20, [tab('log', 0, { total: 4 })], { id: 'log', texts: [] })
    expect(lines).toEqual({ hello: 'Good evening! Nothing open in your tabs. Clean slate!', stops: [], wrapUp: [] })
  })

  it('counts other tabs when the one on screen has nothing to show', () => {
    const lines = greetingLines(23, [tab('a', 0), tab('b', 2), tab('c', 1)], { id: 'a', texts: [] })
    expect(lines.hello).toBe('Good evening! 3 things are open across your tabs.')
    expect(lines.stops).toEqual([])
  })

  it('shortens long items', () => {
    const lines = greetingLines(8, [tab('log', 1)], {
      id: 'log',
      texts: ['Write the quarterly report for the whole team and send it']
    })
    expect(lines.stops[0]).toBe('Just “Write the quarterly report for…”.')
  })
})

describe('closed-out items', () => {
  it('are left out of what the buddy reads', () => {
    const root = document.createElement('div')
    root.innerHTML =
      '<ul class="mu-task-list">' +
      '<li class="mu-task-list-item"><input class="mu-task-list-checkbox" type="checkbox"><p class="mu-paragraph"><span class="mu-paragraph-content">keep</span></p></li>' +
      '<li class="mu-task-list-item mu-task-list-item-closed"><input class="mu-task-list-checkbox" type="checkbox"><p class="mu-paragraph"><span class="mu-paragraph-content">dropped</span></p></li>' +
      '</ul>'
    expect(readChecklistItems(root)).toEqual([{ text: 'keep', checked: false }])
  })
})

describe('greetWithToday', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  /** Notes has nothing to do and is on screen, so the greeting hops to todo. */
  const setup = () => {
    let active = 'notes'
    const performances: string[][] = []
    const brain = {
      performing: false,
      perform: (steps: Array<{ do: string; text?: string; fn?: () => void }>) => {
        performances.push(steps.filter((step) => step.text).map((step) => step.text ?? ''))
        // Each performance ends in a cue for the next; run it as the brain would.
        steps.forEach((step) => step.do === 'cue' && step.fn?.())
        return true
      }
    }
    const host = {
      brain,
      size: { width: 80, height: 80 },
      bounds: () => ({ left: 0, top: 0, right: 800, bottom: 600 }),
      highlight: () => {},
      enabled: () => true,
      tabs: () => [
        { id: 'notes', name: 'notes.md', markdown: '# Notes\n' },
        { id: 'todo', name: 'todo.md', markdown: '- [ ] Plan sprint\n' }
      ],
      activeId: () => active,
      switchTo: (id: string) => {
        active = id
        return true
      }
    } as unknown as GreetingHost
    return { host, brain, performances, pick: (id: string) => (active = id) }
  }

  it('hops to the tab with open items, then says hello there', () => {
    const { host, performances } = setup()
    greetWithToday(host)
    expect(performances).toEqual([['Hopping over to todo.md…']])
    vi.runAllTimers()
    expect(performances).toHaveLength(2)
  })

  it('stops if the user picks another tab before it carries on', () => {
    const { host, performances, pick } = setup()
    greetWithToday(host)
    pick('notes')
    vi.runAllTimers()
    expect(performances).toHaveLength(1)
  })

  it('stops if something else is playing when it would carry on', () => {
    const { host, brain, performances } = setup()
    greetWithToday(host)
    brain.performing = true
    vi.runAllTimers()
    expect(performances).toHaveLength(1)
  })
})
