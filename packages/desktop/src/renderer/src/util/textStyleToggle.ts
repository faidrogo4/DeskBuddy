import { textStyleClass, TEXT_STYLE_CLASS_PREFIX } from 'common/textStyles'

/**
 * Applying named text styles to a block's raw Markdown (see
 * common/textStyles.ts). Offsets are positions in that raw text, the same
 * offsets the editor's caret uses.
 *
 * Style spans are never nested: the editor's inline-HTML lexer pairs an open
 * tag with the first `</span>` after it, so a span inside another would cut
 * the outer one short. Giving text a second style replaces the first.
 */

interface Segment {
  /** Style id, or null for unstyled text. */
  style: string | null
  /** Raw Markdown inside the span, or the unstyled text itself. */
  text: string
}

export interface StyledEdit {
  text: string
  start: number
  end: number
}

const openTag = (id: string): string => `<span class="${textStyleClass(id)}">`
const CLOSE_TAG = '</span>'
const OPEN_PATTERN = new RegExp(`<span class="${TEXT_STYLE_CLASS_PREFIX}([a-z0-9][a-z0-9-]*)">`, 'g')

/** Split `raw` into unstyled runs and style spans. A span left open, or holding another span, stays plain text. */
const parse = (raw: string): Segment[] => {
  const segments: Segment[] = []
  let at = 0
  const pattern = new RegExp(OPEN_PATTERN)
  for (let match = pattern.exec(raw); match; match = pattern.exec(raw)) {
    const contentStart = match.index + match[0].length
    const close = raw.indexOf(CLOSE_TAG, contentStart)
    const inner = raw.indexOf('<span', contentStart)
    if (close === -1 || (inner !== -1 && inner < close)) continue
    if (match.index > at) segments.push({ style: null, text: raw.slice(at, match.index) })
    segments.push({ style: match[1], text: raw.slice(contentStart, close) })
    at = close + CLOSE_TAG.length
    pattern.lastIndex = at
  }
  if (at < raw.length) segments.push({ style: null, text: raw.slice(at) })
  return segments
}

const serialize = (segments: Segment[]): string =>
  segments.map((s) => (s.style ? openTag(s.style) + s.text + CLOSE_TAG : s.text)).join('')

interface Spot {
  rawStart: number
  contentStart: number
  rawEnd: number
}

const layout = (segments: Segment[]): Spot[] => {
  let at = 0
  return segments.map((s) => {
    const rawStart = at
    const contentStart = s.style ? at + openTag(s.style).length : at
    at = contentStart + s.text.length + (s.style ? CLOSE_TAG.length : 0)
    return { rawStart, contentStart, rawEnd: at }
  })
}

/**
 * Where a raw caret position sits:
 * - `in`: inside a style span (a position within its tags counts as the
 *   nearer end of its content);
 * - `plain`: in unstyled text;
 * - `gap`: between two spans, or before or after one with no text beside it.
 *   `index` is the segment that follows.
 */
type Place =
  | { kind: 'in'; index: number; offset: number }
  | { kind: 'plain'; index: number; offset: number }
  | { kind: 'gap'; index: number }

const place = (segments: Segment[], spots: Spot[], raw: number): Place => {
  for (let i = 0; i < segments.length; i++) {
    const { rawStart, contentStart, rawEnd } = spots[i]
    if (segments[i].style && raw > rawStart && raw < rawEnd) {
      return { kind: 'in', index: i, offset: Math.max(0, Math.min(segments[i].text.length, raw - contentStart)) }
    }
  }
  for (let i = 0; i < segments.length; i++) {
    const { rawStart, rawEnd } = spots[i]
    if (!segments[i].style && raw >= rawStart && raw <= rawEnd) return { kind: 'plain', index: i, offset: raw - rawStart }
  }
  const next = spots.findIndex((spot) => spot.rawStart >= raw)
  return { kind: 'gap', index: next === -1 ? segments.length : next }
}

/** Offset into the concatenated contents of every segment. */
const contentOffset = (segments: Segment[], at: Place): number => {
  let before = 0
  for (let i = 0; i < at.index && i < segments.length; i++) before += segments[i].text.length
  return at.kind === 'gap' ? before : before + at.offset
}

const toChars = (segments: Segment[]): { content: string; styles: Array<string | null> } => {
  const styles: Array<string | null> = []
  for (const s of segments) for (let i = 0; i < s.text.length; i++) styles.push(s.style)
  return { content: segments.map((s) => s.text).join(''), styles }
}

const fromChars = (content: string, styles: Array<string | null>): Segment[] => {
  const out: Segment[] = []
  for (let i = 0; i < content.length; i++) {
    const last = out[out.length - 1]
    if (last && last.style === styles[i]) last.text += content[i]
    else out.push({ style: styles[i], text: content[i] })
  }
  return out
}

/**
 * Raw position of content offset `c`. A selection's start goes inside the span
 * of the character after it, its end inside the span of the character before
 * it, so the selection covers just the text.
 */
const rawOffset = (segments: Segment[], c: number, side: 'start' | 'end'): number => {
  const spots = layout(segments)
  let before = 0
  for (let i = 0; i < segments.length; i++) {
    const length = segments[i].text.length
    const inside = side === 'start' ? c >= before && c < before + length : c > before && c <= before + length
    if (inside) return spots[i].contentStart + (c - before)
    before += length
  }
  return c > 0 && spots.length ? spots[spots.length - 1].rawEnd : 0
}

/**
 * Raw position of content offset `c` for a caret typing in `style`: inside a
 * span of that style when one reaches `c`, otherwise outside every span.
 */
const caretAt = (segments: Segment[], c: number, style: string | null): number => {
  const spots = layout(segments)
  let before = 0
  let outside = 0
  for (let i = 0; i < segments.length; i++) {
    const length = segments[i].text.length
    if (c >= before && c <= before + length && segments[i].style === style) {
      return spots[i].contentStart + (c - before)
    }
    if (c === before + length) outside = spots[i].rawEnd
    before += length
  }
  return outside
}

const restyleRange = (
  raw: string,
  start: number,
  end: number,
  restyle: (current: Array<string | null>) => string | null
): StyledEdit => {
  const segments = parse(raw)
  const spots = layout(segments)
  const [lo, hi] = start <= end ? [start, end] : [end, start]
  const from = contentOffset(segments, place(segments, spots, lo))
  const to = contentOffset(segments, place(segments, spots, hi))
  const { content, styles } = toChars(segments)
  const next = restyle(styles.slice(from, to))
  for (let i = from; i < to; i++) styles[i] = next
  const result = fromChars(content, styles)
  return { text: serialize(result), start: rawOffset(result, from, 'start'), end: rawOffset(result, to, 'end') }
}

/** Glue neighbours of the same style back together, keeping `keep` (the caret's span) as it is. */
const tidy = (segments: Segment[], keep: Segment): Segment[] => {
  const out: Segment[] = []
  for (const s of segments) {
    if (!s.text && s !== keep) continue
    const last = out[out.length - 1]
    if (last && s !== keep && last !== keep && last.style === s.style) last.text += s.text
    else out.push(s)
  }
  return out
}

/** Rebuild with `caret` spliced in at segment `index`, and put the caret at the start of its content. */
const withCaret = (segments: Segment[], caret: Segment): StyledEdit => {
  const result = tidy(segments, caret)
  const at = layout(result)[result.indexOf(caret)].contentStart
  return { text: serialize(result.filter((s) => s.text || s.style)), start: at, end: at }
}

/**
 * Toggle style `id` at the caret or on the selection `[start, end)` of `raw`.
 *
 * - A selection gets the style, or loses it when all of it already has it.
 * - A caret switches what gets typed next. Outside the style, an empty span
 *   opens around the caret (or the caret steps back into a span of that style
 *   it is right next to). Inside it, typing goes back to unstyled text from
 *   the caret on, splitting the span when the caret is mid-way through it.
 */
export const toggleTextStyle = (raw: string, start: number, end: number, id: string): StyledEdit => {
  if (start !== end) {
    return restyleRange(raw, start, end, (current) => (current.every((s) => s === id) ? null : id))
  }

  const segments = parse(raw)
  const spots = layout(segments)
  const at = place(segments, spots, start)

  if (at.kind === 'in') {
    const here = segments[at.index]
    const head = { style: here.style, text: here.text.slice(0, at.offset) }
    const tail = { style: here.style, text: here.text.slice(at.offset) }
    const caret: Segment = { style: here.style === id ? null : id, text: '' }
    return withCaret([...segments.slice(0, at.index), head, caret, tail, ...segments.slice(at.index + 1)], caret)
  }

  // The segments touching the caret on either side, if it sits on an edge.
  const previousIndex = at.kind === 'gap' || at.offset === 0 ? at.index - 1 : -1
  const nextIndex =
    at.kind === 'gap' ? at.index : at.offset === segments[at.index].text.length ? at.index + 1 : -1
  if (segments[previousIndex]?.style === id) {
    const inside = spots[previousIndex].contentStart + segments[previousIndex].text.length
    return { text: raw, start: inside, end: inside }
  }
  if (segments[nextIndex]?.style === id) {
    const inside = spots[nextIndex].contentStart
    return { text: raw, start: inside, end: inside }
  }

  const caret: Segment = { style: id, text: '' }
  if (at.kind === 'gap') {
    return withCaret([...segments.slice(0, at.index), caret, ...segments.slice(at.index)], caret)
  }
  const here = segments[at.index]
  return withCaret(
    [
      ...segments.slice(0, at.index),
      { style: null, text: here.text.slice(0, at.offset) },
      caret,
      { style: null, text: here.text.slice(at.offset) },
      ...segments.slice(at.index + 1)
    ],
    caret
  )
}

/** Remove every style from the selection, or from the whole span the caret is in. */
export const clearTextStyle = (raw: string, start: number, end: number): StyledEdit => {
  if (start !== end) return restyleRange(raw, start, end, () => null)
  const segments = parse(raw)
  const spots = layout(segments)
  const at = place(segments, spots, start)
  if (at.kind !== 'in') return { text: raw, start, end }
  const caret = spots[at.index].rawStart + at.offset
  segments[at.index] = { style: null, text: segments[at.index].text }
  const { content, styles } = toChars(segments)
  return { text: serialize(fromChars(content, styles)), start: caret, end: caret }
}

/** The style text typed at the caret `offset` would get, or null. */
export const textStyleAt = (raw: string, offset: number): string | null => {
  const segments = parse(raw)
  const at = place(segments, layout(segments), offset)
  return at.kind === 'in' ? segments[at.index].style : null
}

/**
 * The caret position equivalent to `offset` but past any style tags in
 * `direction`, so deleting one character from there removes text, not part of
 * a tag. Null when the neighbouring character is already text.
 */
export const besideTags = (raw: string, offset: number, direction: 'backward' | 'forward'): number | null => {
  const segments = parse(raw)
  const spots = layout(segments)
  let at = offset
  let moved: boolean
  do {
    moved = false
    segments.forEach((segment, i) => {
      if (!segment.style) return
      const { rawStart, contentStart, rawEnd } = spots[i]
      const contentEnd = contentStart + segment.text.length
      // Each hop crosses one tag; an empty span takes two.
      const hop =
        direction === 'backward'
          ? at === rawEnd ? contentEnd : at === contentStart ? rawStart : null
          : at === rawStart ? contentStart : at === contentEnd ? rawEnd : null
      if (hop !== null && hop !== at) {
        at = hop
        moved = true
      }
    })
  } while (moved)
  return at === offset ? null : at
}

/** Whether `[start, end)` overlaps any style tag in `raw`. */
export const rangeTouchesTag = (raw: string, start: number, end: number): boolean => {
  const segments = parse(raw)
  const [lo, hi] = start <= end ? [start, end] : [end, start]
  return layout(segments).some(({ rawStart, contentStart, rawEnd }, i) => {
    const style = segments[i].style
    if (!style) return false
    const closeStart = contentStart + segments[i].text.length
    return (lo < contentStart && hi > rawStart) || (lo < rawEnd && hi > closeStart)
  })
}

/**
 * Replace the text selected between `start` and `end` with `insert`, keeping
 * every tag paired. The inserted text takes the style the selection starts in.
 */
export const replaceStyledRange = (raw: string, start: number, end: number, insert: string): StyledEdit => {
  const segments = parse(raw)
  const spots = layout(segments)
  const [lo, hi] = start <= end ? [start, end] : [end, start]
  const startPlace = place(segments, spots, lo)
  const from = contentOffset(segments, startPlace)
  const to = contentOffset(segments, place(segments, spots, hi))
  const style = startPlace.kind === 'in' ? segments[startPlace.index].style : null
  const { content, styles } = toChars(segments)
  const result = fromChars(content.slice(0, from) + insert + content.slice(to), [
    ...styles.slice(0, from),
    ...Array.from(insert, () => style),
    ...styles.slice(to)
  ])
  const caret = caretAt(result, from + insert.length, style)
  return { text: serialize(result), start: caret, end: caret }
}

/**
 * The Markdown for `[start, end)` of `raw` taken on its own: the selected text
 * with the styles it has, each in a whole span, so a copy that starts or ends
 * inside a span doesn't carry half of it.
 */
export const styledSlice = (raw: string, start: number, end: number): string => {
  const segments = parse(raw)
  const spots = layout(segments)
  const [lo, hi] = start <= end ? [start, end] : [end, start]
  const from = contentOffset(segments, place(segments, spots, lo))
  const to = contentOffset(segments, place(segments, spots, hi))
  const { content, styles } = toChars(segments)
  return serialize(fromChars(content.slice(from, to), styles.slice(from, to)))
}

/**
 * Close the style span the caret is in at the caret and reopen it after, so a
 * paragraph break there leaves a whole span on each side. Null outside a span.
 */
export const splitStyleAt = (raw: string, offset: number): StyledEdit | null => {
  const segments = parse(raw)
  const spots = layout(segments)
  const at = place(segments, spots, offset)
  if (at.kind !== 'in') return null
  const here = segments[at.index]
  const head: Segment = { style: here.style, text: here.text.slice(0, at.offset) }
  const tail: Segment = { style: here.style, text: here.text.slice(at.offset) }
  const result = [...segments.slice(0, at.index), head, tail, ...segments.slice(at.index + 1)].filter(
    (segment) => segment.text
  )
  const resultSpots = layout(result)
  const caret = head.text
    ? resultSpots[result.indexOf(head)].rawEnd
    : tail.text
      ? resultSpots[result.indexOf(tail)].rawStart
      : spots[at.index].rawStart
  return { text: serialize(result), start: caret, end: caret }
}

/**
 * The raw range a word deletion from `offset` covers: any spaces, then the run
 * of non-space characters beyond them, measured in text and ignoring tags.
 */
export const wordRange = (
  raw: string,
  offset: number,
  direction: 'backward' | 'forward'
): [number, number] => {
  const segments = parse(raw)
  const c = contentOffset(segments, place(segments, layout(segments), offset))
  const { content } = toChars(segments)
  const isSpace = (i: number): boolean => /\s/.test(content[i] ?? '')
  let j = c
  if (direction === 'backward') {
    while (j > 0 && isSpace(j - 1)) j--
    while (j > 0 && !isSpace(j - 1)) j--
    return [rawOffset(segments, j, 'start'), offset]
  }
  while (j < content.length && isSpace(j)) j++
  while (j < content.length && !isSpace(j)) j++
  return [offset, rawOffset(segments, j, 'end')]
}
