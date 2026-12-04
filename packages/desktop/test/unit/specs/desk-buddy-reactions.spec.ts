import { beforeEach, describe, expect, it } from 'vitest'
import { BuddyBrain, type Bounds } from '@/components/deskBuddy/brain'
import { Director, standBeside } from '@/components/deskBuddy/director'
import { ScriptedCommentator, clip } from '@/components/deskBuddy/commentary/scripted'
import type { BuddyEvent, ChecklistToggledEvent, DocumentSnapshot } from '@/components/deskBuddy/commentary/types'
import { findActiveEditor, readChecklistItems, readDocument, readableText } from '@/components/deskBuddy/reader'
import { diffChecklistItems } from '@/components/deskBuddy/watch'
import { BUDDY, DEFAULT_POSE } from '@/components/deskBuddy/sprites'

const size = { width: 64, height: 56 }
const bounds: Bounds = { left: 0, top: 30, right: 1200, bottom: 800 }

// ---------------------------------------------------------------------------
// A document in muya's DOM shape, with layout faked (jsdom has none).
// ---------------------------------------------------------------------------

const place = (element: Element, top: number, height: number, left = 300, width = 500): void => {
  element.getBoundingClientRect = () =>
    ({ top, bottom: top + height, left, right: left + width, height, width, x: left, y: top }) as DOMRect
}

const heading = (text: string, level = 1): string =>
  `<h${level} class="mu-atx-heading"><span class="mu-content mu-atxheading-content"><span class="mu-hide mu-remove">${'#'.repeat(level)}</span><span class="mu-plain-text">${text}</span></span></h${level}>`
const item = (text: string, checked: boolean, nested = ''): string =>
  `<li class="mu-task-list-item"><input class="mu-task-list-checkbox${checked ? ' mu-checkbox-checked' : ''}" type="checkbox"><p class="mu-paragraph"><span class="mu-content mu-paragraph-content">${text}</span></p>${nested}</li>`
const list = (items: string): string => `<ul class="mu-task-list">${items}</ul>`

let editor: HTMLElement

const mount = (body: string): HTMLElement => {
  document.body.innerHTML = `<div class="editor-pane pane-active"><div class="editor-wrapper"><div class="editor-component mu-editor"><div class="mu-container">${body}</div></div></div></div>`
  editor = document.querySelector('.editor-component') as HTMLElement
  place(editor, 40, 700)
  return editor
}

describe('desk buddy reader', () => {
  beforeEach(() => {
    mount(
      heading('Today') +
        '<p class="mu-paragraph"><span class="mu-content mu-paragraph-content">Some <span class="mu-hide">**</span>bold<span class="mu-hide">**</span> words</span></p>' +
        list(item('Coffee', true) + item('Write intro', false, list(item('Outline', false)))) +
        '<pre class="mu-code-block"><span class="mu-content mu-language-input">ts</span><code>let a</code></pre>'
    )
    const blocks = editor.querySelectorAll('.mu-container > *')
    place(blocks[0]!, 60, 40)
    place(blocks[1]!, 110, 24)
    place(blocks[2]!, 900, 80) // the checklist, scrolled out of view
    place(blocks[3]!, 150, 60)
  })

  it('finds the active pane, but not in source mode', () => {
    expect(findActiveEditor()).toBe(editor)
    editor.parentElement!.classList.add('source')
    expect(findActiveEditor()).toBeNull()
  })

  it('reads text without the Markdown syntax muya hides', () => {
    expect(readableText(editor.querySelector('h1')!)).toBe('Today')
    expect(readableText(editor.querySelector('p')!)).toBe('Some bold words')
  })

  it('counts a nested list toward the outermost one', () => {
    const { snapshot } = readDocument(editor)
    expect(snapshot.checklists).toHaveLength(1)
    expect(snapshot.checklists[0]).toMatchObject({ done: 1, total: 3 })
    expect(readChecklistItems(editor).map((entry) => entry.text)).toEqual(['Coffee', 'Write intro', 'Outline'])
  })

  it('marks only what is in view as visible', () => {
    const { snapshot } = readDocument(editor)
    expect(snapshot.headings[0]).toMatchObject({ text: 'Today', level: 1, visible: true })
    expect(snapshot.checklists[0]!.visible).toBe(false)
    expect(snapshot.codeBlocks[0]).toEqual({ language: 'ts', visible: true })
  })

  it('resolves a target back to its element, anchored on the text', () => {
    const { resolve } = readDocument(editor)
    const found = resolve({ kind: 'checklistItem', index: 0, item: 1 })
    expect(found?.element.matches('li.mu-task-list-item')).toBe(true)
    expect(found?.anchor.textContent).toBe('Write intro')
    expect(resolve({ kind: 'heading', index: 5 })).toBeNull()
  })
})

describe('checklist diffing', () => {
  const items = (...entries: Array<[string, boolean]>) => entries.map(([text, checked]) => ({ text, checked }))

  it('spots a check even after the item moved to the end', () => {
    const before = items(['A', false], ['B', false], ['C', true])
    const after = items(['B', false], ['A', true], ['C', true])
    expect(diffChecklistItems(before, after)).toEqual({ checked: true, items: ['A'] })
  })

  it('spots an uncheck and several checks at once', () => {
    expect(diffChecklistItems(items(['A', true]), items(['A', false]))).toEqual({ checked: false, items: ['A'] })
    expect(diffChecklistItems(items(['P', false], ['c', false]), items(['P', true], ['c', true]))).toEqual({
      checked: true,
      items: ['P', 'c']
    })
  })

  it('ignores typing, adding and removing items', () => {
    expect(diffChecklistItems(items(['Writ', false]), items(['Write', false]))).toBeNull()
    expect(diffChecklistItems(items(['A', false]), items(['A', false], ['B', false]))).toBeNull()
    expect(diffChecklistItems(items(['A', false]), items(['A', false]))).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// Commentator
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
  item: 2,
  done: 5,
  total: 13,
  remaining: ['A', 'B'],
  streak: 1,
  ...overrides
})

describe('scripted commentator', () => {
  const commentator = (): ScriptedCommentator => new ScriptedCommentator(() => 0)

  it('comments on jumping to another file, by name', () => {
    const reaction = commentator().react({ type: 'fileOpened', file, previous: { id: 'a', name: 'a.md' }, returning: false, recentSwitches: 1 })
    expect(reaction?.say).toContain('todo.md')
  })

  it('notices coming back to a file and tab hopping', () => {
    const buddy = commentator()
    expect(buddy.react({ type: 'fileOpened', file, previous: null, returning: true, recentSwitches: 1 })?.say).toBe('Back to todo.md!')
    expect(buddy.react({ type: 'fileOpened', file, previous: null, returning: true, recentSwitches: 5 })?.gesture).toBe('shrug')
  })

  it('points at a visible checklist and reads out its progress', () => {
    const reaction = commentator().react({
      type: 'fileGlance',
      file,
      snapshot: snapshot({
        headings: [{ level: 1, text: 'Today', visible: true }],
        checklists: [
          { items: [], done: 0, total: 2, visible: false },
          { items: [], done: 4, total: 13, visible: true }
        ]
      })
    })
    expect(reaction).toMatchObject({ gesture: 'point', target: { kind: 'checklist', index: 1 } })
    expect(reaction?.say).toBe('This list has 13 items, 4 done. 9 to go!')
    expect(reaction?.prop?.kind).toBe('glasses')
  })

  it('falls back to headings, then other blocks, then the page itself', () => {
    const buddy = commentator()
    expect(buddy.react({ type: 'fileGlance', file, snapshot: snapshot({ headings: [{ level: 2, text: 'Plans', visible: true }] }) })?.target).toEqual({ kind: 'heading', index: 0 })
    expect(buddy.react({ type: 'fileGlance', file, snapshot: snapshot({ tables: [{ visible: true }] }) })?.target).toEqual({ kind: 'table', index: 0 })
    expect(buddy.react({ type: 'fileGlance', file, snapshot: snapshot({ wordCount: 0 }) })?.gesture).toBe('think')
    expect(buddy.react({ type: 'fileGlance', file, snapshot: snapshot() })).toBeNull()
  })

  it('reacts to checks by progress: plain, halfway, one left, complete', () => {
    const buddy = commentator()
    expect(buddy.react(toggled({}))).toMatchObject({ gesture: 'point', target: { kind: 'checklistItem', index: 0, item: 2 } })
    expect(buddy.react(toggled({ done: 7, total: 13 }))?.say).toMatch(/halfway/i)
    expect(buddy.react(toggled({ done: 12, total: 13, remaining: ['Ship it'] }))?.say).toBe('Just one left: “Ship it”!')
    const done = buddy.react(toggled({ done: 13, total: 13, remaining: [] }))
    expect(done).toMatchObject({ gesture: 'cheer', prop: { kind: 'partyHat' } })
  })

  it('cheers a streak and shrugs at an uncheck', () => {
    const buddy = commentator()
    expect(buddy.react(toggled({ streak: 3 }))?.say).toContain('3 in a row')
    const undone = buddy.react(toggled({ checked: false, done: 4 }))
    expect(undone?.gesture).toBe('shrug')
    expect(buddy.react(toggled({ checked: false, done: 12, total: 13 }))?.prop).toBeNull()
  })

  it('never repeats the same line twice in a row', () => {
    const buddy = commentator()
    const first = buddy.react(toggled({ done: 3 }))?.say
    const second = buddy.react(toggled({ done: 3 }))?.say
    expect(first).not.toBe(second)
  })

  it('clips long document text to bubble size', () => {
    expect(clip('a'.repeat(50), 10)).toBe('aaaaaaaaa…')
    expect(clip('  short\n text ')).toBe('short text')
  })
})

// ---------------------------------------------------------------------------
// Performances and the director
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

describe('desk buddy performances', () => {
  it('runs over, talks and points the way it was told', () => {
    const brain = new BuddyBrain({ size, bounds, start: { x: 900, y: 700 }, random: () => 0.5 })
    const clock = ticker(brain)
    brain.perform(
      [
        { do: 'goto', to: { x: 400, y: 300 } },
        { do: 'say', text: 'Look at this!' },
        { do: 'gesture', gesture: 'point', ms: 1000, toward: { x: 300, y: 270 } }
      ],
      clock.now()
    )
    clock.advance(1000)
    expect(brain.view(clock.now()).speech).toBeNull()
    clock.advance(1500)
    expect(brain.x).toBeCloseTo(400)
    expect(brain.view(clock.now()).speech?.text).toBe('Look at this!')
    expect(brain.view(clock.now()).pose.arms).toBe('point')
    expect(brain.facing).toBe(-1)
    clock.advance(1100)
    expect(brain.performing).toBe(false)
  })

  it('stops performing as soon as the user grabs it', () => {
    const brain = new BuddyBrain({ size, bounds, start: { x: 900, y: 700 }, random: () => 0.5 })
    const clock = ticker(brain)
    brain.perform([{ do: 'goto', to: { x: 100, y: 300 } }], clock.now())
    clock.advance(200)
    brain.pointerDown(brain.x, brain.y - 20, clock.now())
    expect(brain.performing).toBe(false)
    expect(brain.activity).not.toBe('walk')
  })

  it('wears a prop until it times out', () => {
    const brain = new BuddyBrain({ size, bounds, start: { x: 600, y: 400 }, random: () => 0.5 })
    const clock = ticker(brain)
    brain.perform([{ do: 'wear', prop: 'partyHat', ms: 500 }], clock.now())
    expect(brain.view(clock.now()).pose.prop).toBe('partyHat')
    clock.advance(600)
    expect(brain.view(clock.now()).pose.prop).toBeNull()
  })

  it('draws props and the pointing arm', () => {
    const hat = BUDDY.compose({ ...DEFAULT_POSE, prop: 'partyHat' })
    expect(Math.min(...hat.map(([, y]) => y))).toBeLessThan(0)
    const glasses = BUDDY.compose({ ...DEFAULT_POSE, prop: 'glasses' })
    expect(glasses.some(([, , role]) => role === 'frame')).toBe(true)
    const pointing = BUDDY.compose({ ...DEFAULT_POSE, arms: 'point' })
    expect(pointing).toContainEqual([15, 6, 'body'])
  })
})

describe('desk buddy director', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

  const setup = (enabled = true) => {
    mount(list(item('Coffee', true) + item('Write intro', false) + item('Review PR', false)))
    const listElement = editor.querySelector('ul')!
    place(listElement, 200, 90)
    listElement.querySelectorAll('.mu-paragraph-content').forEach((text, index) => place(text, 200 + index * 30, 24, 330, 120))
    const brain = new BuddyBrain({ size, bounds, start: { x: 1000, y: 700 }, random: () => 0.5 })
    const clock = ticker(brain)
    const timers: Array<() => void> = []
    const highlighted: Element[] = []
    const director = new Director({
      brain,
      commentator: new ScriptedCommentator(() => 0),
      size,
      bounds: () => bounds,
      readActive: () => readDocument(editor),
      highlight: (element) => highlighted.push(element),
      enabled: () => enabled,
      now: clock.now,
      later: (fn) => {
        timers.push(fn)
        return () => timers.splice(timers.indexOf(fn), 1)
      }
    })
    director.startWith({ id: 'a', name: 'notes.md' })
    return { brain, clock, timers, highlighted, director, listElement }
  }

  it('comments on a file switch, then walks over and points at the visible checklist', async() => {
    const { brain, clock, timers, highlighted, director, listElement } = setup()
    director.fileOpened({ id: 'b', name: 'todo.md' })
    await flush()
    expect(brain.view(clock.now()).speech?.text).toContain('todo.md')

    timers.shift()!()
    await flush()
    clock.advance(3000)
    expect(brain.view(clock.now()).speech?.text).toMatch(/3 items, 1 done|1 of 3|2 to go/)
    expect(highlighted).toContain(listElement)
    expect(brain.x).toBeGreaterThan(800)
  })

  it('points at the item just checked and counts what is left', async() => {
    const { brain, clock, highlighted, director } = setup()
    const second = editor.querySelectorAll('li')[1]!
    second.querySelector('input')!.classList.add('mu-checkbox-checked')
    director.checklistChanged({ checked: true, items: ['Write intro'] })
    await flush()
    clock.advance(3000)
    expect(brain.view(clock.now()).speech?.text).toBe('Just one left: “Review PR”!')
    expect(highlighted).toContain(second)
  })

  it('stays quiet when reactions are turned off', async() => {
    const { brain, clock, timers, director } = setup(false)
    director.fileOpened({ id: 'b', name: 'todo.md' })
    await flush()
    expect(timers).toHaveLength(0)
    expect(brain.view(clock.now()).speech).toBeNull()
  })

  it('stands to the right of a target when there is room, else to the left', () => {
    const rect = { left: 300, right: 800, top: 200, height: 24 }
    expect(standBeside(rect, size, bounds)).toMatchObject({ x: 844, toward: { x: 800 } })
    expect(standBeside(rect, size, { ...bounds, right: 850 })).toMatchObject({ x: 256, toward: { x: 300 } })
  })
})
