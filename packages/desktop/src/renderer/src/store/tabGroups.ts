/**
 * Chrome-style tab groups: pure helpers the editor store builds on. A group
 * owns a contiguous run of tabs; membership lives in a tab-id → group-id map so
 * the tab objects themselves stay untouched.
 */

export const TAB_GROUP_COLORS = [
  'grey',
  'blue',
  'red',
  'yellow',
  'green',
  'pink',
  'purple',
  'cyan',
  'orange'
] as const

export type TabGroupColor = (typeof TAB_GROUP_COLORS)[number]

// Chrome's group palette; each reads on both light and dark tab bars.
export const TAB_GROUP_HEX: Readonly<Record<TabGroupColor, string>> = {
  grey: '#5f6368',
  blue: '#1a73e8',
  red: '#d93025',
  yellow: '#f9ab00',
  green: '#1e8e3e',
  pink: '#d01884',
  purple: '#9334e6',
  cyan: '#007b83',
  orange: '#fa903e'
}

export interface TabGroup {
  id: string
  name: string
  color: TabGroupColor
  collapsed: boolean
}

/** Tab id → group id. Tabs not in a group are absent. */
export type TabGroupMembership = Record<string, string>

export const isTabGroupColor = (value: unknown): value is TabGroupColor =>
  typeof value === 'string' && (TAB_GROUP_COLORS as readonly string[]).includes(value)

/** The first color no group uses yet, cycling once all are taken (like Chrome). */
export const nextGroupColor = (groups: readonly TabGroup[]): TabGroupColor => {
  const used = new Set(groups.map((group) => group.color))
  return (
    TAB_GROUP_COLORS.find((color) => !used.has(color)) ??
    TAB_GROUP_COLORS[groups.length % TAB_GROUP_COLORS.length]
  )
}

/**
 * Reorder `tabIds` so every group's tabs sit together, anchored where the
 * group's first tab already is. Ungrouped tabs and order within a group keep
 * their relative positions.
 */
export const arrangeTabIds = (
  tabIds: readonly string[],
  membership: TabGroupMembership
): string[] => {
  const placed = new Set<string>()
  const result: string[] = []
  for (const id of tabIds) {
    if (placed.has(id)) continue
    const groupId = membership[id]
    if (!groupId) {
      result.push(id)
      placed.add(id)
      continue
    }
    for (const member of tabIds) {
      if (membership[member] === groupId && !placed.has(member)) {
        result.push(member)
        placed.add(member)
      }
    }
  }
  return result
}

/**
 * Which group a tab belongs to after being dropped between two neighbors,
 * given each neighbor's group (null for an ungrouped tab or the bar's edge).
 * Landing inside a group joins it; staying next to its own group keeps it;
 * anywhere else leaves.
 */
export const groupAfterDrop = (
  currentGroup: string | null,
  prevGroup: string | null,
  nextGroup: string | null
): string | null => {
  if (prevGroup && prevGroup === nextGroup) return prevGroup
  if (currentGroup && (currentGroup === prevGroup || currentGroup === nextGroup)) return currentGroup
  return null
}

/** Groups that still have at least one tab, and membership limited to open tabs. */
export const pruneTabGroups = (
  tabIds: readonly string[],
  groups: readonly TabGroup[],
  membership: TabGroupMembership
): { groups: TabGroup[]; membership: TabGroupMembership } => {
  const open = new Set(tabIds)
  const known = new Set(groups.map((group) => group.id))
  const kept: TabGroupMembership = {}
  for (const [tabId, groupId] of Object.entries(membership)) {
    if (open.has(tabId) && known.has(groupId)) kept[tabId] = groupId
  }
  const used = new Set(Object.values(kept))
  return { groups: groups.filter((group) => used.has(group.id)), membership: kept }
}

/** Validate groups read back from a buffered window state. */
export const sanitizeTabGroups = (value: unknown): TabGroup[] => {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): TabGroup[] => {
    const group = item as Partial<TabGroup> | null
    if (!group || typeof group.id !== 'string') return []
    return [
      {
        id: group.id,
        name: typeof group.name === 'string' ? group.name : '',
        color: isTabGroupColor(group.color) ? group.color : 'grey',
        collapsed: group.collapsed === true
      }
    ]
  })
}
