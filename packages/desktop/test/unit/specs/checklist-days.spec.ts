import { describe, expect, it } from 'vitest'
import {
  focusItemIndexes,
  itemDays,
  parseHeadingDay,
  scanMarkdown,
  summarizeItems,
  type DocumentPart,
  type ItemStatus
} from '@/util/checklistDays'

const today = { year: 2026, month: 12, day: 4 }
const heading = (text: string, level = 2): DocumentPart => ({ kind: 'heading', level, text })
const item = (status: ItemStatus = 'open'): DocumentPart => ({ kind: 'item', status })

describe('parseHeadingDay', () => {
  it.each([
    ['2026-12-04', { year: 2026, month: 12, day: 4 }],
    ['Thursday, Dec 4, 2026', { year: 2026, month: 12, day: 4 }],
    ['December 3rd', { year: 2026, month: 12, day: 3 }],
    ['3 Dec 2026', { year: 2026, month: 12, day: 3 }],
    ['the 2nd of December', { year: 2026, month: 12, day: 2 }],
    ['12/1/26', { year: 2026, month: 12, day: 1 }],
    ['Log 2025.11.30', { year: 2025, month: 11, day: 30 }]
  ])('reads %s', (text, day) => {
    expect(parseHeadingDay(text, today)).toEqual(day)
  })

  it('takes a month far ahead without a year as last year', () => {
    expect(parseHeadingDay('Jun 30', { year: 2027, month: 1, day: 2 })).toEqual({ year: 2027, month: 6, day: 30 })
    expect(parseHeadingDay('Dec 30', { year: 2027, month: 1, day: 2 })).toEqual({ year: 2026, month: 12, day: 30 })
  })

  it('ignores headings without a date and impossible dates', () => {
    expect(parseHeadingDay('Groceries', today)).toBeNull()
    expect(parseHeadingDay('Version 2 of 3', today)).toBeNull()
    expect(parseHeadingDay('Feb 30, 2026', today)).toBeNull()
  })
})

describe('itemDays', () => {
  it('gives each item the day of the nearest dated heading above it', () => {
    const parts = [
      item(),
      heading('Dec 3'),
      item(),
      heading('Notes', 3),
      item(),
      heading('Dec 4'),
      item(),
      heading('Dec 5'),
      item()
    ]
    expect(itemDays(parts, today)).toEqual(['undated', 'past', 'past', 'today', 'future'])
  })

  it('ends a day at an undated heading of the same level or higher', () => {
    const parts = [heading('## Dec 3'), item(), heading('Someday', 2), item(), heading('Projects', 1), item()]
    expect(itemDays(parts, today)).toEqual(['past', 'undated', 'undated'])
  })
})

describe('focusItemIndexes', () => {
  it("picks today's open items when the file has a today section", () => {
    const parts = [heading('Dec 3'), item(), heading('Dec 4'), item('done'), item(), item('closed'), item()]
    expect(focusItemIndexes(summarizeItems(parts, today))).toEqual([2, 4])
  })

  it('otherwise picks every open item not left over from an earlier day', () => {
    const parts = [item(), heading('Dec 2'), item(), heading('Dec 9'), item(), item('done')]
    expect(focusItemIndexes(summarizeItems(parts, today))).toEqual([0, 2])
  })
})

describe('scanMarkdown', () => {
  it('reads headings and task items, skipping front matter and code', () => {
    const markdown = [
      '---',
      'title: Log',
      '---',
      '# Daily log',
      '',
      'Dec 3, 2026',
      '-----------',
      '- [ ] open',
      '  - [x] done',
      '1. [-] closed',
      '> - [X] quoted',
      '```',
      '- [ ] in code',
      '## not a heading',
      '```',
      '- plain bullet',
      '- [ ]no space'
    ].join('\n')
    expect(scanMarkdown(markdown)).toEqual([
      { kind: 'heading', level: 1, text: 'Daily log' },
      { kind: 'heading', level: 2, text: 'Dec 3, 2026' },
      { kind: 'item', status: 'open' },
      { kind: 'item', status: 'done' },
      { kind: 'item', status: 'closed' },
      { kind: 'item', status: 'done' }
    ])
  })

  it('does not take a dash under a list item for a heading', () => {
    expect(scanMarkdown('- [ ] a\n---\n')).toEqual([{ kind: 'item', status: 'open' }])
  })
})
