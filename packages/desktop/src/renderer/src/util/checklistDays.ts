/**
 * Which day each checklist item belongs to, for files kept as a running log
 * with a dated heading per day ("## Dec 4, 2026", "## 2026-12-04", ...).
 *
 * An item belongs to the nearest dated heading above it, until a heading of
 * the same or a higher level without a date ends that day's section. Items
 * above the first dated heading, or in a file without any, belong to no day.
 *
 * The same walk serves three readers of a document: muya's state (closing out
 * a file), the rendered editor (the buddy's greeting) and plain Markdown (tabs
 * that aren't on screen), so each only has to turn its document into a flat
 * list of headings and items.
 */

export type ItemStatus = 'open' | 'done' | 'closed'

export type DocumentPart =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'item'; status: ItemStatus }

/** Where an item sits relative to today. */
export type ItemDay = 'today' | 'past' | 'future' | 'undated'

/** A calendar day, compared as a number like 20261204. */
export interface Day {
  year: number
  month: number
  day: number
}

export const dayKey = ({ year, month, day }: Day): number => year * 10000 + month * 100 + day

export const toDay = (date: Date): Day => ({
  year: date.getFullYear(),
  month: date.getMonth() + 1,
  day: date.getDate()
})

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec'
]
const MONTH_NAME = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?'
const ORDINAL = '(?:st|nd|rd|th)?'

const ISO = /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/
// Month first, as written in the US: 12/4/2026, 12-04-26.
const NUMERIC = /(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/
const MONTH_DAY = new RegExp(`\\b${MONTH_NAME}\\s+(\\d{1,2})${ORDINAL}\\b(?:,?\\s+(\\d{4})\\b)?`, 'i')
const DAY_MONTH = new RegExp(`\\b(\\d{1,2})${ORDINAL}\\s+(?:of\\s+)?${MONTH_NAME}(?:,?\\s+(\\d{4})\\b)?`, 'i')

const isValid = ({ year, month, day }: Day): boolean => {
  if (month < 1 || month > 12 || day < 1) return false
  return day <= new Date(year, month, 0).getDate()
}

const monthIndex = (name: string): number => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1

/**
 * A day without a year is taken as the one in the current year, unless that
 * is more than about six months ahead, which reads as last year's: a log
 * opened in January still has December's entries.
 */
const withYear = (month: number, day: number, year: string | undefined, today: Day): Day => {
  if (year) return { year: Number(year), month, day }
  return { year: month - today.month > 6 ? today.year - 1 : today.year, month, day }
}

/** The day a heading is dated, or null when it has no recognizable date. */
export const parseHeadingDay = (text: string, today: Day): Day | null => {
  const iso = ISO.exec(text)
  if (iso) {
    const found = { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) }
    return isValid(found) ? found : null
  }
  const monthDay = MONTH_DAY.exec(text)
  if (monthDay) {
    const found = withYear(monthIndex(monthDay[1] ?? ''), Number(monthDay[2]), monthDay[3], today)
    return isValid(found) ? found : null
  }
  const dayMonth = DAY_MONTH.exec(text)
  if (dayMonth) {
    const found = withYear(monthIndex(dayMonth[2] ?? ''), Number(dayMonth[1]), dayMonth[3], today)
    return isValid(found) ? found : null
  }
  const numeric = NUMERIC.exec(text)
  if (numeric) {
    const short = numeric[3] ?? ''
    const year = short.length === 2 ? 2000 + Number(short) : Number(short)
    const found = { year, month: Number(numeric[1]), day: Number(numeric[2]) }
    return isValid(found) ? found : null
  }
  return null
}

/** The day of each item in `parts`, in order. Headings get no entry. */
export const itemDays = (parts: DocumentPart[], today: Day): ItemDay[] => {
  const todayKey = dayKey(today)
  let section: { level: number; day: ItemDay } | null = null
  const days: ItemDay[] = []
  for (const part of parts) {
    if (part.kind === 'heading') {
      const day = parseHeadingDay(part.text, today)
      if (day) {
        const key = dayKey(day)
        section = {
          level: part.level,
          day: key === todayKey ? 'today' : key < todayKey ? 'past' : 'future'
        }
      } else if (section && part.level <= section.level) {
        section = null
      }
      continue
    }
    days.push(section?.day ?? 'undated')
  }
  return days
}

export interface ItemSummary {
  status: ItemStatus
  day: ItemDay
}

export const summarizeItems = (parts: DocumentPart[], today: Day): ItemSummary[] => {
  const days = itemDays(parts, today)
  const items = parts.filter((part): part is Extract<DocumentPart, { kind: 'item' }> => part.kind === 'item')
  return items.map((item, index) => ({ status: item.status, day: days[index] ?? 'undated' }))
}

/**
 * The open items worth starting the day with: today's, when the file has a
 * section for today, else every open item that isn't left over from an
 * earlier day. Returns their indexes among all items.
 */
export const focusItemIndexes = (items: ItemSummary[]): number[] => {
  const hasToday = items.some((item) => item.day === 'today')
  const indexes: number[] = []
  items.forEach((item, index) => {
    if (item.status !== 'open') return
    if (hasToday ? item.day === 'today' : item.day !== 'past') indexes.push(index)
  })
  return indexes
}

// ---------------------------------------------------------------------------
// Plain Markdown, for tabs that aren't rendered
// ---------------------------------------------------------------------------

const FENCE = /^ {0,3}(`{3,}|~{3,})/
const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*#*[ \t]*$/
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/
const TASK = /^[ \t>]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[([ xX-])\](?:[ \t]|$)/
const LIST_OR_QUOTE = /^[ \t]*(?:[-*+>]|\d{1,9}[.)])(?:[ \t]|$)/

const statusOf = (mark: string): ItemStatus => (mark === '-' ? 'closed' : mark === ' ' ? 'open' : 'done')

/** Headings and task items of a Markdown document, skipping code and front matter. */
export const scanMarkdown = (markdown: string): DocumentPart[] => {
  const lines = markdown.split(/\r?\n/)
  const parts: DocumentPart[] = []
  let fence: string | null = null
  let start = 0
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((line, index) => index > 0 && /^(---|\.\.\.)\s*$/.test(line))
    if (end > 0) start = end + 1
  }
  let previous = ''
  for (const line of lines.slice(start)) {
    const marker = FENCE.exec(line)?.[1]
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null
      previous = ''
      continue
    }
    if (marker) {
      fence = marker
      previous = ''
      continue
    }
    const atx = ATX.exec(line)
    const setext = SETEXT.exec(line)
    const task = TASK.exec(line)
    if (atx) {
      parts.push({ kind: 'heading', level: (atx[1] ?? '#').length, text: atx[2] ?? '' })
    } else if (setext && previous.trim() && !LIST_OR_QUOTE.test(previous)) {
      parts.push({ kind: 'heading', level: setext[1]?.startsWith('=') ? 1 : 2, text: previous.trim() })
    } else if (task) {
      parts.push({ kind: 'item', status: statusOf(task[1] ?? ' ') })
    }
    previous = atx || task ? '' : line
  }
  return parts
}
