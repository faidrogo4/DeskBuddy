// Desk buddy settings shared by the main process (context menu labels) and the
// renderer (the buddy itself and its settings).

export const DEFAULT_BUDDY_NAME = 'Buddy'
export const MAX_BUDDY_NAME_LENGTH = 24

/** Trimmed, single-spaced and capped; blank or non-string names become the default name. */
export const normalizeBuddyName = (name: unknown): string => {
  if (typeof name !== 'string') return DEFAULT_BUDDY_NAME
  const cleaned = Array.from(name.replace(/\s+/g, ' ').trim())
    .slice(0, MAX_BUDDY_NAME_LENGTH)
    .join('')
    .trim()
  return cleaned || DEFAULT_BUDDY_NAME
}
