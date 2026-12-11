import { describe, expect, it } from 'vitest'
import {
  besideTags,
  clearTextStyle,
  rangeTouchesTag,
  replaceStyledRange,
  splitStyleAt,
  styledSlice,
  textStyleAt,
  toggleTextStyle,
  type StyledEdit
} from '@/util/textStyleToggle'

// Notation: `{g}` / `{r}` open a span of style `g` / `r`, `{/}` closes it,
// `|` is a caret and `[...]` a selection.
const expand = (s: string): string =>
  s.replace(/\{([a-z0-9-]+)\}/g, '<span class="textstyle-$1">').replace(/\{\/\}/g, '</span>')
const shrink = (s: string): string =>
  s.replace(/<span class="textstyle-([a-z0-9-]+)">/g, '{$1}').replace(/<\/span>/g, '{/}')

const parseMarks = (input: string): { raw: string; start: number; end: number } => {
  const raw = expand(input)
  const caret = raw.indexOf('|')
  if (caret !== -1) return { raw: raw.replace('|', ''), start: caret, end: caret }
  const start = raw.indexOf('[')
  const end = raw.indexOf(']') - 1
  return { raw: raw.replace('[', '').replace(']', ''), start, end }
}

const show = ({ text, start, end }: StyledEdit): string => {
  const marked =
    start === end ? text.slice(0, start) + '|' + text.slice(start) : text.slice(0, start) + '[' + text.slice(start, end) + ']' + text.slice(end)
  return shrink(marked)
}

const toggle = (input: string, id = 'g'): string => {
  const { raw, start, end } = parseMarks(input)
  return show(toggleTextStyle(raw, start, end, id))
}
const clear = (input: string): string => {
  const { raw, start, end } = parseMarks(input)
  return show(clearTextStyle(raw, start, end))
}

describe('toggleTextStyle on a selection', () => {
  it('styles the selection', () => {
    expect(toggle('call [the bank] today')).toBe('call {g}[the bank]{/} today')
  })

  it('removes the style when the whole selection already has it', () => {
    expect(toggle('call {g}[the bank]{/} today')).toBe('call [the bank] today')
  })

  it('unstyles just the selected part of a span', () => {
    expect(toggle('{g}call [the] bank{/}')).toBe('{g}call {/}[the]{g} bank{/}')
  })

  it('extends a span when the selection only partly has the style', () => {
    expect(toggle('{g}call{/} [the bank]')).toBe('{g}call{/} {g}[the bank]{/}')
    expect(toggle('{g}ca[ll{/} the] bank')).toBe('{g}ca[ll the]{/} bank')
  })

  it('replaces another style rather than nesting spans', () => {
    expect(toggle('{r}call [the] bank{/}', 'g')).toBe('{r}call {/}{g}[the]{/}{r} bank{/}')
  })

  it('keeps Markdown inside the span as it was', () => {
    expect(toggle('[**bold** and `code`]')).toBe('{g}[**bold** and `code`]{/}')
  })
})

describe('toggleTextStyle at a caret (typing mode)', () => {
  it('opens an empty span around the caret', () => {
    expect(toggle('note: |')).toBe('note: {g}|{/}')
    expect(toggle('ab|cd')).toBe('ab{g}|{/}cd')
  })

  it('pressed again inside the empty span, takes it away', () => {
    expect(toggle('note: {g}|{/}')).toBe('note: |')
  })

  it('at the end of a span, steps out of it so typing is unstyled', () => {
    expect(toggle('note: {g}call|{/}')).toBe('note: {g}call{/}|')
    expect(toggle('{g}call|{/} later')).toBe('{g}call{/}| later')
  })

  it('in the middle of a span, splits it at the caret', () => {
    expect(toggle('{g}ca|ll{/}')).toBe('{g}ca{/}|{g}ll{/}')
  })

  it('right after stepping out, steps back in instead of opening a second span', () => {
    expect(toggle('{g}call{/}|')).toBe('{g}call|{/}')
    expect(toggle('{g}call{/}| later')).toBe('{g}call|{/} later')
    expect(toggle('x |{g}call{/}')).toBe('x {g}|call{/}')
  })

  it('switches to another style mid-span by splitting it', () => {
    expect(toggle('{r}ca|ll{/}', 'g')).toBe('{r}ca{/}{g}|{/}{r}ll{/}')
    expect(toggle('{r}|{/}', 'g')).toBe('{g}|{/}')
  })

  it('treats a caret inside the tags as the nearer end of the text', () => {
    const raw = '<span class="textstyle-g">call</span>'
    expect(show(toggleTextStyle(raw, 5, 5, 'g'))).toBe('|{g}call{/}')
  })
})

describe('clearTextStyle', () => {
  it('unstyles a selection across spans of different styles', () => {
    expect(clear('{g}a[b{/} {r}c]d{/}')).toBe('{g}a{/}[b c]{r}d{/}')
  })

  it('at a caret, unwraps the whole span it is in', () => {
    expect(clear('x {g}ca|ll{/} y')).toBe('x ca|ll y')
  })

  it('leaves unstyled text alone', () => {
    expect(clear('plain| text')).toBe('plain| text')
  })
})

describe('textStyleAt', () => {
  it('names the style typing at the caret would get', () => {
    const raw = expand('a {g}bc{/} d')
    expect(textStyleAt(raw, raw.indexOf('bc') + 1)).toBe('g')
    expect(textStyleAt(raw, raw.indexOf(' d'))).toBeNull()
    expect(textStyleAt(raw, 1)).toBeNull()
  })
})

describe('parsing hand-written spans', () => {
  it('leaves a span with no closing tag as plain text', () => {
    // `{g}` on the left is the unclosed tag, kept as text.
    expect(toggle('{g}open [x]')).toBe('{g}open {g}[x]{/}')
  })
})

describe('besideTags', () => {
  const beside = (input: string, direction: 'backward' | 'forward'): string | null => {
    const { raw, start } = parseMarks(input)
    const to = besideTags(raw, start, direction)
    return to === null ? null : shrink(raw.slice(0, to) + '|' + raw.slice(to))
  }

  it('leaves a caret between two characters of text alone', () => {
    expect(beside('a|b {g}cd{/}', 'backward')).toBeNull()
    expect(beside('{g}c|d{/}', 'forward')).toBeNull()
  })

  it('steps back over a closing tag so Backspace deletes the last styled character', () => {
    expect(beside('{g}cd{/}| e', 'backward')).toBe('{g}cd|{/} e')
  })

  it('steps back over an opening tag so Backspace deletes the character before the span', () => {
    expect(beside('ab{g}|cd{/}', 'backward')).toBe('ab|{g}cd{/}')
  })

  it('steps forward over tags so Delete removes the next character', () => {
    expect(beside('ab|{g}cd{/}', 'forward')).toBe('ab{g}|cd{/}')
    expect(beside('{g}cd|{/}e', 'forward')).toBe('{g}cd{/}|e')
  })

  it('crosses adjacent spans and empty ones in one go', () => {
    expect(beside('{g}ab{/}{r}|cd{/}', 'backward')).toBe('{g}ab|{/}{r}cd{/}')
    expect(beside('a{g}{/}|b', 'backward')).toBe('a|{g}{/}b')
  })
})

describe('rangeTouchesTag', () => {
  const touches = (input: string): boolean => {
    const { raw, start, end } = parseMarks(input)
    return rangeTouchesTag(raw, start, end)
  }

  it('is false for a selection within one run of text', () => {
    expect(touches('[ab] {g}cd{/}')).toBe(false)
    expect(touches('{g}[cd]{/}')).toBe(false)
  })

  it('is true when the selection covers either tag', () => {
    expect(touches('a[b {g}c]d{/}')).toBe(true)
    expect(touches('{g}c[d{/} e]')).toBe(true)
  })
})

describe('replaceStyledRange', () => {
  const replace = (input: string, insert: string): string => {
    const { raw, start, end } = parseMarks(input)
    return show(replaceStyledRange(raw, start, end, insert))
  }

  it('deletes across a tag without leaving it unpaired', () => {
    expect(replace('Call the {g}plu[mber{/} no]w', '')).toBe('Call the {g}plu|{/}w')
    expect(replace('Ca[ll the {g}plu]mber{/}', '')).toBe('Ca|{g}mber{/}')
  })

  it('gives typed text the style the selection starts in', () => {
    expect(replace('{g}a[b{/} c]d', 'X')).toBe('{g}aX|{/}d')
    expect(replace('a[b {g}c]d{/}', 'X')).toBe('aX|{g}d{/}')
  })

  it('drops a span whose text is all deleted', () => {
    expect(replace('a[b {g}cd{/} e]f', '')).toBe('a|f')
  })
})

describe('splitStyleAt', () => {
  const split = (input: string): string | null => {
    const { raw, start } = parseMarks(input)
    const edit = splitStyleAt(raw, start)
    return edit && show(edit)
  }

  it('closes and reopens the span at the caret', () => {
    expect(split('Call {g}plum|ber{/} now')).toBe('Call {g}plum{/}|{g}ber{/} now')
  })

  it('moves the caret out of the span at either end instead', () => {
    expect(split('Call {g}|plumber{/}')).toBe('Call |{g}plumber{/}')
    expect(split('Call {g}plumber|{/}')).toBe('Call {g}plumber{/}|')
  })

  it('drops an empty span the caret is in', () => {
    expect(split('Task: {g}|{/}')).toBe('Task: |')
  })

  it('is null outside a span', () => {
    expect(split('Call| {g}plumber{/}')).toBeNull()
  })
})

describe('styledSlice', () => {
  const slice = (input: string): string => {
    const { raw, start, end } = parseMarks(input)
    return shrink(styledSlice(raw, start, end))
  }

  it('closes a span the selection ends inside', () => {
    expect(slice('Call [the {g}plumb]er{/} now')).toBe('the {g}plumb{/}')
  })

  it('reopens a span the selection starts inside', () => {
    expect(slice('Call the {g}plumb[er{/} now]')).toBe('{g}er{/} now')
  })

  it('keeps whole spans and plain text as they are', () => {
    expect(slice('[Call {g}the{/} {r}plumber{/}]')).toBe('Call {g}the{/} {r}plumber{/}')
    expect(slice('Call [the] {g}plumber{/}')).toBe('the')
  })

  it('reads a selection whose ends sit on tags as the text between them', () => {
    const raw = expand('Call {g}plumber{/} now')
    const open = raw.indexOf('<span')
    expect(shrink(styledSlice(raw, open, raw.length))).toBe('{g}plumber{/} now')
    expect(shrink(styledSlice(raw, raw.length, open))).toBe('{g}plumber{/} now')
  })

  it('is empty for an empty selection', () => {
    expect(slice('Call {g}plu|mber{/}')).toBe('')
  })
})
