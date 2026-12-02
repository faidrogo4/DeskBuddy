import { describe, expect, it } from 'vitest'
import {
  TAB_GROUP_COLORS,
  arrangeTabIds,
  groupAfterDrop,
  nextGroupColor,
  pruneTabGroups,
  sanitizeTabGroups,
  type TabGroup
} from '@/store/tabGroups'

const group = (id: string, color: TabGroup['color'] = 'blue'): TabGroup => ({ id, name: '', color, collapsed: false })

describe('tab groups', () => {
  describe('arrangeTabIds', () => {
    it('pulls a group together at the position of its first tab', () => {
      expect(arrangeTabIds(['a', 'b', 'c', 'd', 'e'], { b: 'g', e: 'g' })).toEqual(['a', 'b', 'e', 'c', 'd'])
    })

    it('keeps ungrouped tabs and in-group order as they were', () => {
      expect(arrangeTabIds(['x', 'a', 'y', 'b', 'z'], { a: 'g1', b: 'g2' })).toEqual(['x', 'a', 'y', 'b', 'z'])
      expect(arrangeTabIds(['c', 'a', 'b'], { a: 'g', b: 'g', c: 'g' })).toEqual(['c', 'a', 'b'])
    })
  })

  describe('groupAfterDrop', () => {
    it('joins a group when dropped between two of its tabs', () => {
      expect(groupAfterDrop(null, 'g', 'g')).toBe('g')
      expect(groupAfterDrop('other', 'g', 'g')).toBe('g')
    })

    it('stays in its group when dropped at either edge of it', () => {
      expect(groupAfterDrop('g', 'g', null)).toBe('g')
      expect(groupAfterDrop('g', null, 'g')).toBe('g')
    })

    it('leaves its group when dropped away from it', () => {
      expect(groupAfterDrop('g', null, null)).toBeNull()
      expect(groupAfterDrop('g', 'h', null)).toBeNull()
    })

    it('does not join a group just by touching its edge', () => {
      expect(groupAfterDrop(null, 'g', null)).toBeNull()
    })
  })

  it('drops emptied groups and memberships of closed tabs', () => {
    const { groups, membership } = pruneTabGroups(['a', 'b'], [group('g1'), group('g2')], {
      a: 'g1',
      closed: 'g2',
      b: 'missing'
    })
    expect(groups.map((item) => item.id)).toEqual(['g1'])
    expect(membership).toEqual({ a: 'g1' })
  })

  it('assigns unused colors first, in Chrome order, then cycles', () => {
    expect(nextGroupColor([])).toBe('grey')
    expect(nextGroupColor([group('a', 'grey')])).toBe('blue')
    const all = TAB_GROUP_COLORS.map((color, i) => group(String(i), color))
    expect(TAB_GROUP_COLORS).toContain(nextGroupColor(all))
  })

  it('reads back only well-formed groups from saved window state', () => {
    expect(
      sanitizeTabGroups([
        { id: 'g', name: 'Chapters', color: 'green', collapsed: true },
        { id: 'h', color: 'not-a-color' },
        { name: 'no id' },
        null
      ])
    ).toEqual([
      { id: 'g', name: 'Chapters', color: 'green', collapsed: true },
      { id: 'h', name: '', color: 'grey', collapsed: false }
    ])
    expect(sanitizeTabGroups('nope')).toEqual([])
  })
})
