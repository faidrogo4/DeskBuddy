import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BuddyBrain, type Bounds } from '@/components/deskBuddy/brain'
import { BUBBLE_MAX_WIDTH, bubbleMaxWidth, emoteOffset, placeBubble } from '@/components/deskBuddy/bubble'
import { Director, standBeside } from '@/components/deskBuddy/director'
import { greetWithToday, type GreetingHost } from '@/components/deskBuddy/greeting'
import { ScriptedCommentator } from '@/components/deskBuddy/commentary/scripted'
import type { BuddyEvent, ChecklistToggledEvent, DocumentSnapshot } from '@/components/deskBuddy/commentary/types'
import { isReadable, readDocument } from '@/components/deskBuddy/reader'

// Buddy and its bubble stay inside the window, and Buddy only points at or
// names what the user can see: not items scrolled away or cut off at an edge.

const size = { width: 64, height: 56 }
const bounds: Bounds = { left: 4, top: 34, right: 1196, bottom: 794 }

// ---------------------------------------------------------------------------
// The speech bubble
// ---------------------------------------------------------------------------

describe('speech bubble placement', () => {
  const bubble = { width: 200, height: 40 }

  it('sits centred over the head when there is room', () => {
    const placement = placeBubble({ x: 600, y: 500, headTop: 444, ...bubble, bounds })
    expect(placement).toEqual({ left: 500, top: 390, tailX: 100, below: false })
  })

  it('slides in toward the middle at the left edge, tail still over the head', () => {
    const placement = placeBubble({ x: 40, y: 500, headTop: 444, ...bubble, bounds })
    expect(placement.left).toBe(bounds.left + 6)
    expect(placement.left + bubble.width).toBeGreaterThan(40 + bubble.width / 2)
    expect(placement.left + placement.tailX).toBe(40)
  })

  it('slides in toward the middle at the right edge', () => {
    const placement = placeBubble({ x: 1170, y: 500, headTop: 444, ...bubble, bounds })
    expect(placement.left + bubble.width).toBe(bounds.right - 6)
    expect(placement.left + placement.tailX).toBe(1170)
  })

  it('opens under the feet when there is no room above the head', () => {
    const placement = placeBubble({ x: 600, y: 120, headTop: 64, ...bubble, bounds })
    expect(placement.below).toBe(true)
    expect(placement.top).toBeGreaterThan(120)
    expect(placement.top + bubble.height).toBeLessThanOrEqual(bounds.bottom)
  })

  it('never leaves the window, wherever the buddy is', () => {
    for (const x of [0, 30, 120, 600, 1100, 1190, 1300]) {
      for (const y of [0, 90, 120, 400, 794, 900]) {
        const { left, top } = placeBubble({ x, y, headTop: y - 56, ...bubble, bounds })
        expect(left).toBeGreaterThanOrEqual(bounds.left)
        expect(left + bubble.width).toBeLessThanOrEqual(bounds.right)
        expect(top).toBeGreaterThanOrEqual(bounds.top)
        expect(top + bubble.height).toBeLessThanOrEqual(bounds.bottom)
      }
    }
  })

  it('gets narrower in a narrow window', () => {
    expect(bubbleMaxWidth(bounds)).toBe(BUBBLE_MAX_WIDTH)
    expect(bubbleMaxWidth({ ...bounds, right: 160 })).toBe(144)
  })

  it('moves the emote to the left of the head near the right edge', () => {
    expect(emoteOffset(600, 30, 21, bounds)).toBe(30)
    expect(emoteOffset(1160, 30, 21, bounds)).toBe(-51)
  })
})

// ---------------------------------------------------------------------------
// What counts as on screen. A document in muya's DOM shape, layout faked.
// ---------------------------------------------------------------------------

const place = (element: Element, top: number, height: number, left = 300, width = 500): void => {
  element.getBoundingClientRect = () =>
    ({ top, bottom: top + height, left, right: left + width, height, width, x: left, y: top }) as DOMRect
}

const item = (text: string, checked: boolean): string =>
  `<li class="mu-task-list-item"><input class="mu-task-list-checkbox${checked ? ' mu-checkbox-checked' : ''}" type="checkbox"><p class="mu-paragraph"><span class="mu-content mu-paragraph-content">${text}</span></p></li>`
const list = (items: string): string => `<ul class="mu-task-list">${items}</ul>`

let editor: HTMLElement

/** The editor shows y 100 to 500 of the window; the tab bar sits above it. */
const mount = (body: string): HTMLElement => {
  document.body.innerHTML = `<div class="editor-pane pane-active"><div class="editor-wrapper"><div class="editor-component mu-editor"><div class="mu-container">${body}</div></div></div></div>`
  editor = document.querySelector('.editor-component') as HTMLElement
  place(editor, 100, 400)
  return editor
}

/** Lays out every item's text 30 px apart from `top`. */
const layOut = (top: number): void => {
  editor.querySelectorAll('ul').forEach((element) => place(element, top, element.querySelectorAll('li').length * 30))
  editor.querySelectorAll('.mu-paragraph-content').forEach((text, index) => place(text, top + index * 30, 24, 330, 120))
}

describe('reading only what is in view', () => {
  it('counts an item cut off at an edge, or under the tab bar, as out of view', () => {
    const area = { top: 100, bottom: 500 }
    const element = document.createElement('span')
    place(element, 120, 24)
    expect(isReadable(element, area)).toBe(true)
    place(element, 90, 24) // half under the tab bar
    expect(isReadable(element, area)).toBe(false)
    place(element, 490, 24) // cut off at the bottom
    expect(isReadable(element, area)).toBe(false)
    place(element, 470, 60) // a long item whose first line shows
    expect(isReadable(element, area)).toBe(true)
  })

  it('flags each item of a list that runs off the bottom of the editor', () => {
    mount(list(['A', 'B', 'C', 'D', 'E'].map((text) => item(text, false)).join('')))
    layOut(400) // A 400, B 430, C 460, D 490 (cut), E 520 (gone)
    const { snapshot } = readDocument(editor)
    expect(snapshot.checklists[0]!.items.map((entry) => entry.visible)).toEqual([true, true, true, false, false])
    expect(snapshot.checklists[0]!.visible).toBe(true)
  })

  it('treats a list with only its edge in view as not on screen', () => {
    mount(list(item('A', false) + item('B', false)))
    layOut(490)
    expect(readDocument(editor).snapshot.checklists[0]!.visible).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// What the buddy says about a partly visible list, and toggles off screen
// ---------------------------------------------------------------------------

const snapshot = (overrides: Partial<DocumentSnapshot> = {}): DocumentSnapshot => ({
  checklists: [],
  headings: [],
  codeBlocks: [],
  tables: [],
  images: [],
  wordCount: 120,
  ...overrides
})

const file = { id: 't1', name: 'todo.md' }
const toggled = (overrides: Partial<ChecklistToggledEvent>): BuddyEvent => ({
  type: 'checklistToggled',
  file,
  checked: true,
  items: ['Write intro'],
  list: 0,
  item: 1,
  done: 3,
  total: 10,
  remaining: ['Review PR'],
  streak: 1,
  ...overrides
})

describe('scripted commentator, partly visible lists', () => {
  const commentator = (): ScriptedCommentator => new ScriptedCommentator(() => 0)

  it('counts only the items on screen and points at the first open one in view', () => {
    const items = [
      { text: 'Old 1', checked: true, visible: false },
      { text: 'Old 2', checked: false, visible: false },
      { text: 'Coffee', checked: true, visible: true },
      { text: 'Write intro', checked: false, visible: true },
      { text: 'Review PR', checked: false, visible: true },
      { text: 'Later', checked: false, visible: false }
    ]
    const reaction = commentator().react({
      type: 'fileGlance',
      file,
      snapshot: snapshot({ checklists: [{ items, done: 2, total: 6, visible: true }] })
    })
    expect(reaction?.target).toEqual({ kind: 'checklistItem', index: 0, item: 3 })
    expect(reaction?.say).toBe('1 of these 3 are done. 2 to go!')
  })

  it('keeps the whole-list lines when every item is in view', () => {
    const items = [
      { text: 'Coffee', checked: true, visible: true },
      { text: 'Write intro', checked: false, visible: true }
    ]
    const reaction = commentator().react({
      type: 'fileGlance',
      file,
      snapshot: snapshot({ checklists: [{ items, done: 1, total: 2, visible: true }] })
    })
    expect(reaction?.target).toEqual({ kind: 'checklist', index: 0 })
  })

  it('does not name or point at a toggled item that is off screen', () => {
    const buddy = commentator()
    for (let i = 0; i < 6; i++) {
      const reaction = buddy.react(toggled({ inView: false, done: 3, total: 10 }))
      expect(reaction?.target).toBeUndefined()
      expect(reaction?.say).not.toContain('Write intro')
    }
    const unchecked = buddy.react(toggled({ checked: false, inView: false, done: 2, total: 10, streak: 0 }))
    expect(unchecked?.target).toBeUndefined()
    expect(unchecked?.say).not.toContain('Write intro')
  })

  it('does not name the last open item when it is scrolled away', () => {
    const buddy = commentator()
    for (let i = 0; i < 4; i++) {
      const reaction = buddy.react(toggled({ done: 9, total: 10, remainingInView: [] }))
      expect(reaction?.say).not.toContain('Review PR')
    }
    expect(buddy.react(toggled({ done: 9, total: 10, remainingInView: ['Review PR'] }))?.say).toBe(
      'Just one left: “Review PR”!'
    )
  })
})

// ---------------------------------------------------------------------------
// The director: matching the right item and only walking to what shows
// ---------------------------------------------------------------------------

const ticker = (brain: BuddyBrain, start = 1000) => {
  let now = start
  brain.tick(now)
  return {
    now: () => now,
    advance: (ms: number) => {
      for (let t = 0; t < ms; t += 16) brain.tick((now += 16))
    }
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

const director = (highlighted: Element[], brain: BuddyBrain, clock: ReturnType<typeof ticker>) => {
  const timers: Array<() => void> = []
  const created = new Director({
    brain,
    commentator: new ScriptedCommentator(() => 0),
    size,
    bounds: () => bounds,
    readActive: () => readDocument(editor),
    highlight: (element) => highlighted.push(element),
    enabled: () => true,
    now: clock.now,
    later: (fn) => {
      timers.push(fn)
      return () => timers.splice(timers.indexOf(fn), 1)
    }
  })
  created.startWith({ id: 'a', name: 'log.md' })
  return { director: created, timers }
}

describe('desk buddy director, in view only', () => {
  it('reacts to the copy of a repeated item that is on screen, not an older one', async() => {
    // Monday's list is scrolled away above; today's is on screen.
    mount(list(item('Workout', true) + item('Read', false)) + list(item('Workout', false) + item('Read', false)))
    const [monday, today] = Array.from(editor.querySelectorAll('ul'))
    place(monday!, -400, 60)
    place(today!, 200, 60)
    const texts = editor.querySelectorAll('.mu-paragraph-content')
    place(texts[0]!, -400, 24)
    place(texts[1]!, -370, 24)
    place(texts[2]!, 200, 24, 330, 120)
    place(texts[3]!, 230, 24, 330, 120)
    // Today's Workout gets checked.
    editor.querySelectorAll('li')[2]!.querySelector('input')!.classList.add('mu-checkbox-checked')

    const brain = new BuddyBrain({ size, bounds, start: { x: 1000, y: 700 }, random: () => 0.5 })
    const clock = ticker(brain)
    const highlighted: Element[] = []
    director(highlighted, brain, clock).director.checklistChanged({ checked: true, items: ['Workout'] })
    await flush()
    clock.advance(3000)
    expect(highlighted).toContain(editor.querySelectorAll('li')[2])
    expect(brain.view(clock.now()).speech?.text).toBe('Just one left: “Read”!')
    // Standing beside today's item, inside the window.
    expect(brain.y).toBeGreaterThan(200)
    expect(brain.y).toBeLessThan(300)
  })

  it('walks to an item in view, not to the top of a list that starts above the editor', async() => {
    mount(list(['A', 'B', 'C', 'D', 'E', 'F'].map((text) => item(text, false)).join('')))
    layOut(30) // A, B and C (at 30, 60, 90) sit above the editor, under the tab bar
    const brain = new BuddyBrain({ size, bounds, start: { x: 1000, y: 700 }, random: () => 0.5 })
    const clock = ticker(brain)
    const highlighted: Element[] = []
    const { director: buddy, timers } = director(highlighted, brain, clock)
    buddy.fileOpened({ id: 'b', name: 'todo.md' })
    await flush()
    timers.shift()!()
    await flush()
    clock.advance(3000)
    const items = editor.querySelectorAll('li')
    expect(highlighted).toContain(items[3])
    expect(brain.view(clock.now()).speech?.text).toMatch(/these 3|3 unchecked/)
  })

  it('points at the visible part of a block that starts above the editor', () => {
    const rect = { left: 300, right: 800, top: -200, height: 500 }
    const spot = standBeside(rect, size, bounds, { top: 100, bottom: 500 })
    expect(spot.toward.y).toBeGreaterThanOrEqual(100)
  })
})

// ---------------------------------------------------------------------------
// The launch greeting
// ---------------------------------------------------------------------------

describe('greeting, in view only', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('skips an item that is still out of view after scrolling, instead of naming it', () => {
    mount(list(item('Plan sprint', false) + item('Ship it', false)))
    const [first, second] = Array.from(editor.querySelectorAll('.mu-paragraph-content'))
    place(first!, 200, 24, 330, 120)
    place(second!, 900, 24, 330, 120) // far below, and the scroll doesn't get there
    Element.prototype.scrollIntoView = vi.fn()

    const said: string[] = []
    const brain = {
      performing: false,
      perform: (steps: Array<{ do: string; text?: string; fn?: () => void }>) => {
        steps.forEach((step) => {
          if (step.text) said.push(step.text)
          if (step.do === 'cue') step.fn?.()
        })
        return true
      }
    }
    const host = {
      brain,
      size,
      bounds: () => bounds,
      highlight: () => {},
      enabled: () => true,
      tabs: () => [{ id: 'todo', name: 'todo.md', markdown: '- [ ] Plan sprint\n- [ ] Ship it\n' }],
      activeId: () => 'todo',
      switchTo: () => false
    } as unknown as GreetingHost

    greetWithToday(host)
    vi.runAllTimers()
    expect(said).toContain('First up: “Plan sprint”.')
    expect(said.some((line) => line.includes('Ship it'))).toBe(false)
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })
})
