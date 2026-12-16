import type {
  BuddyEvent,
  ChecklistToggledEvent,
  Commentator,
  DocumentSnapshot,
  FileOpenedEvent,
  Reaction,
  TargetRef
} from './types'

// Hand-written reactions: the buddy's voice until a language model takes over
// the Commentator role. Lines are English only. `{name}` placeholders are
// filled from the event; a line is never picked twice in a row for the same
// situation.

const PARTY_HAT_MS = 20_000

/** Shortens text from the document so a line stays bubble-sized. */
export const clip = (text: string, max = 32): string => {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  )

const LINES = {
  firstFile: ["Ooh, {file}. Let's see what's in here.", 'Opening {file}! Let me have a look.'],
  newFile: [
    'Hopping over to {file}!',
    'Ooh, {file}! New territory.',
    "{file}? Let's take a look.",
    'Off to {file} we go!'
  ],
  returning: ['Back to {file}!', '{file} again? Missed it already.', 'Ah, {file}. Good to see you again.'],
  untitled: ['A brand new file! Fresh start.', 'Ooh, a blank slate.'],
  rapid: [
    'So many files! Looking for something?',
    'Whee, tab tour! Where are we landing?',
    'Hop, hop, hop! I can barely keep up.'
  ],

  listDone: ['This whole list is done. Impressive!', '{total} for {total}! Nothing left here.'],
  listFresh: [
    '{total} things on this list and none checked yet. Where do we start?',
    'A fresh list: {total} to go!'
  ],
  listOneLeft: ['Just one item left on this list!', '{done} of {total} done. One to go!'],
  listProgress: [
    'This list has {total} items, {done} done. {left} to go!',
    "{done} of {total} done here. Let's knock out a few more!",
    "{left} things left on this list. You've got this."
  ],
  // Only part of the list is on screen: talk about the items in view, not the
  // ones scrolled away.
  partDone: ['Everything I can see here is checked off. Nice!', 'All {total} of these are done!'],
  partFresh: ['{total} unchecked right here. Where do we start?', 'None of these {total} checked yet!'],
  partOneLeft: ['Just one unchecked item in view!', '{done} of these {total} done. One to go!'],
  partProgress: ['{done} of these {total} are done. {left} to go!', "{left} unchecked right here. You've got this."],
  heading: ['“{heading}”... sounds important.', "Ooh, “{heading}”. I'm intrigued.", '“{heading}”. Got it.'],
  code: ["Code! I'll pretend I understand it.", 'Ooh, some code. Fancy.'],
  codeLanguage: ['Ooh, some {language}. Fancy.', "{language}! I'll pretend I understand it."],
  table: ['A table! Very organized.', 'Rows and columns. My favorite.'],
  image: ['Ooh, a picture!', 'Nice, an image.'],
  empty: ['A blank page. The possibilities!', "Nothing here yet. Let's write something!"],
  longRead: ["That's a lot of words. Reading glasses on!", 'Big document! Let me get my glasses.'],

  checkedAll: ['That\'s the whole list! All {total} done!', 'ALL DONE! Party time!', 'Every single one. You did it!'],
  checkedMany: ['{count} at once? Efficient!', 'Whoa, {count} in one go!'],
  checkedStreak: ["That's {streak} in a row! You're on fire.", 'On a roll! {left} left.'],
  checkedOneLeft: ['Just one left: “{last}”!', 'One more to go!', 'Only one left on this list!'],
  checkedHalfway: ['Halfway there! {done} of {total}.', 'Past the halfway mark!'],
  checked: [
    '“{item}”: done!',
    'Check! {left} to go.',
    'Nice! {done} of {total} done.',
    'Another one bites the dust.',
    'Boom. Done.'
  ],
  uncheckedFromDone: ["Wait, the list isn't done anymore?", 'Un-finishing the list? Bold move.'],
  unchecked: [
    'Back on the list it goes.',
    "Plot twist: “{item}” isn't done after all.",
    'Un-done? Happens to the best of us.',
    'Back to {done} of {total}.',
    "No worries, we'll get it next time."
  ]
} satisfies Record<string, string[]>

type LineKey = keyof typeof LINES

export class ScriptedCommentator implements Commentator {
  private readonly lastPick = new Map<LineKey, number>()

  constructor(private readonly random: () => number = Math.random) {}

  react(event: BuddyEvent): Reaction | null {
    switch (event.type) {
      case 'fileOpened':
        return this.fileOpened(event)
      case 'fileGlance':
        return this.glance(event.snapshot)
      case 'checklistToggled':
        return event.checked ? this.checked(event) : this.unchecked(event)
    }
  }

  /**
   * A line for `key`. Lines with a placeholder in `avoid` are skipped: those
   * would name something that isn't on screen.
   */
  private line(key: LineKey, values: Record<string, string | number> = {}, avoid: string[] = []): string {
    const all: readonly string[] = LINES[key]
    const allowed = all
      .map((_, index) => index)
      .filter((index) => !avoid.some((placeholder) => all[index]!.includes(`{${placeholder}}`)))
    const options = allowed.length ? allowed : all.map((_, index) => index)
    let pick = Math.floor(this.random() * options.length)
    if (options.length > 1 && options[pick] === this.lastPick.get(key)) pick = (pick + 1) % options.length
    const index = options[pick] ?? 0
    this.lastPick.set(key, index)
    return fill(all[index] ?? all[0] ?? '', values)
  }

  private fileOpened(event: FileOpenedEvent): Reaction {
    const file = clip(event.file.name, 28)
    if (event.recentSwitches >= 4) return { say: this.line('rapid'), gesture: 'shrug' }
    if (event.returning) return { say: this.line('returning', { file }), gesture: 'wave' }
    if (/^untitled/i.test(event.file.name)) return { say: this.line('untitled') }
    return { say: this.line(event.previous ? 'newFile' : 'firstFile', { file }) }
  }

  /** Comments on the most interesting thing on screen: lists, then headings, then other blocks. */
  private glance(snapshot: DocumentSnapshot): Reaction | null {
    const glasses = { kind: 'glasses', ms: 4500 } as const
    /** The first block of a kind that's on screen, with its index. */
    const onScreen = <T extends { visible: boolean }>(blocks: T[]): [T, number] | null => {
      const index = blocks.findIndex((block) => block.visible)
      const block = blocks[index]
      return block ? [block, index] : null
    }

    const list = onScreen(snapshot.checklists)
    if (list) {
      const [checklist, index] = list
      // Items without a known visibility count as on screen.
      const inView = checklist.items
        .map((item, position) => ({ item, position }))
        .filter(({ item }) => item.visible !== false)
      const whole = inView.length === checklist.items.length
      if (whole) {
        const { done, total } = checklist
        const left = total - done
        const key: LineKey =
          done === total ? 'listDone' : done === 0 ? 'listFresh' : left === 1 ? 'listOneLeft' : 'listProgress'
        return {
          say: this.line(key, { done, total, left }),
          gesture: 'point',
          target: { kind: 'checklist', index },
          prop: glasses
        }
      }
      // Part of the list is scrolled away: count and point at what shows.
      const total = inView.length
      const done = inView.filter(({ item }) => item.checked).length
      const left = total - done
      const key: LineKey =
        done === total ? 'partDone' : done === 0 ? 'partFresh' : left === 1 ? 'partOneLeft' : 'partProgress'
      const first = inView.find(({ item }) => !item.checked) ?? inView[0]!
      return {
        say: this.line(key, { done, total, left }),
        gesture: 'point',
        target: { kind: 'checklistItem', index, item: first.position },
        prop: glasses
      }
    }

    const heading = onScreen(snapshot.headings)
    if (heading) {
      return {
        say: this.line('heading', { heading: clip(heading[0].text, 28) }),
        gesture: 'point',
        target: { kind: 'heading', index: heading[1] },
        prop: glasses
      }
    }

    const pointAt = (target: TargetRef, say: string): Reaction => ({ say, gesture: 'point', target })
    const code = onScreen(snapshot.codeBlocks)
    if (code) {
      const [{ language }, index] = code
      return pointAt(
        { kind: 'codeBlock', index },
        language ? this.line('codeLanguage', { language: clip(language, 16) }) : this.line('code')
      )
    }
    const table = onScreen(snapshot.tables)
    if (table) return pointAt({ kind: 'table', index: table[1] }, this.line('table'))
    const image = onScreen(snapshot.images)
    if (image) return pointAt({ kind: 'image', index: image[1] }, this.line('image'))

    if (snapshot.wordCount === 0) return { say: this.line('empty'), gesture: 'think' }
    if (snapshot.wordCount > 800) return { say: this.line('longRead'), gesture: 'think', prop: glasses }
    return null
  }

  /** The changed item to point at, unless it is off screen. */
  private toggledTarget(event: ChecklistToggledEvent): TargetRef | undefined {
    return event.inView === false ? undefined : { kind: 'checklistItem', index: event.list, item: event.item }
  }

  /** Placeholders that would name something off screen. */
  private offScreen(event: ChecklistToggledEvent): string[] {
    const avoid = event.inView === false ? ['item'] : []
    const last = event.remaining[0]
    const inView = event.remainingInView ?? event.remaining
    if (last === undefined || !inView.includes(last)) avoid.push('last')
    return avoid
  }

  private checked(event: ChecklistToggledEvent): Reaction {
    const { done, total, streak } = event
    const count = event.items.length
    const left = total - done
    const target = this.toggledTarget(event)
    const avoid = this.offScreen(event)
    const values = { done, total, left, count, streak, item: clip(event.items[0] ?? '') }

    if (left === 0) {
      return {
        say: this.line('checkedAll', values),
        gesture: 'cheer',
        target,
        prop: { kind: 'partyHat', ms: PARTY_HAT_MS }
      }
    }
    if (count > 1) return { say: this.line('checkedMany', values), gesture: 'cheer', target }
    if (streak >= 3) return { say: this.line('checkedStreak', values), gesture: 'cheer', target }
    if (left === 1) {
      return {
        say: this.line('checkedOneLeft', { ...values, last: clip(event.remaining[0] ?? '', 24) }, avoid),
        gesture: 'point',
        target
      }
    }
    const before = done - count
    if (done * 2 >= total && before * 2 < total) {
      return { say: this.line('checkedHalfway', values), gesture: 'cheer', target }
    }
    return { say: this.line('checked', values, avoid), gesture: 'point', target }
  }

  private unchecked(event: ChecklistToggledEvent): Reaction {
    const { done, total } = event
    const target = this.toggledTarget(event)
    const wasComplete = done + event.items.length === total
    if (wasComplete) {
      return { say: this.line('uncheckedFromDone'), gesture: 'shrug', target, prop: null }
    }
    return {
      say: this.line('unchecked', { done, total, item: clip(event.items[0] ?? '') }, this.offScreen(event)),
      gesture: 'shrug',
      target
    }
  }
}
