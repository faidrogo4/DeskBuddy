import type { Gesture } from '../brain'
import type { PropKind } from '../sprites'

// The contract between what happens in the app and what the buddy says about
// it. Everything here is plain data so an implementation can be scripted
// (scripted.ts), driven by a local language model, or replaced in tests,
// without touching how the buddy moves or how the app is watched.

export interface FileInfo {
  /** The editor's tab id: stable while the tab is open. */
  id: string
  name: string
}

export interface ChecklistItemInfo {
  text: string
  checked: boolean
  /** Whether the user can read this item on screen right now; left out when unknown. */
  visible?: boolean
}

export interface ChecklistInfo {
  /** Every item in the list, nested items included, in document order. */
  items: ChecklistItemInfo[]
  done: number
  total: number
  /** Whether at least one of the list's items can be read on screen right now. */
  visible: boolean
}

export interface HeadingInfo {
  level: number
  text: string
  visible: boolean
}

export interface BlockInfo {
  visible: boolean
}

export interface CodeBlockInfo extends BlockInfo {
  /** As written after the opening fence; empty when none was given. */
  language: string
}

/**
 * What the buddy can read of the open document. Lists hold every block of
 * that kind in document order, each flagged with whether it is on screen, so
 * a target's index means the same thing to the reader and the commentator.
 */
export interface DocumentSnapshot {
  /** Outermost task lists; a nested list counts toward the list it sits in. */
  checklists: ChecklistInfo[]
  headings: HeadingInfo[]
  codeBlocks: CodeBlockInfo[]
  tables: BlockInfo[]
  images: BlockInfo[]
  wordCount: number
}

/** Something in the document the buddy can walk up to and point at. */
export type TargetRef =
  | { kind: 'checklist'; index: number }
  | { kind: 'checklistItem'; index: number; item: number }
  | { kind: 'heading'; index: number }
  | { kind: 'codeBlock'; index: number }
  | { kind: 'table'; index: number }
  | { kind: 'image'; index: number }

export interface FileOpenedEvent {
  type: 'fileOpened'
  file: FileInfo
  /** The file shown before, or null when this is the first since launch. */
  previous: FileInfo | null
  /** Whether this file was already shown earlier in the session. */
  returning: boolean
  /** Files switched to in the last 30 seconds, this one included. */
  recentSwitches: number
}

/** A beat after a file opens: what's on screen once it has rendered. */
export interface FileGlanceEvent {
  type: 'fileGlance'
  file: FileInfo
  snapshot: DocumentSnapshot
}

export interface ChecklistToggledEvent {
  type: 'checklistToggled'
  file: FileInfo
  /** True when items were checked off, false when unchecked. */
  checked: boolean
  /** Text of each item that changed; more than one when a parent took its sub-items along. */
  items: string[]
  /** The outermost list the items belong to, and the first changed item's index in it. */
  list: number
  item: number
  /** The list's counts after the change. */
  done: number
  total: number
  /** Unchecked items still on the list, in order. */
  remaining: string[]
  /** The unchecked items still on the list that are on screen; defaults to all of `remaining`. */
  remainingInView?: string[]
  /**
   * Whether the first changed item is on screen. When it isn't (an undo of a
   * check further up the file, say), the buddy neither names nor points at it.
   */
  inView?: boolean
  /** Items checked off in a row recently, this change included; 0 for an uncheck. */
  streak: number
}

export type BuddyEvent = FileOpenedEvent | FileGlanceEvent | ChecklistToggledEvent

/**
 * What the buddy does about an event. The vocabulary is deliberately small and
 * closed, so a language model's answer can be constrained to exactly these
 * fields and values.
 */
export interface Reaction {
  say?: string
  gesture?: Gesture
  /** Where to walk and what to face (and highlight) while gesturing. */
  target?: TargetRef
  /** Something to put on (or `null` to take off) and how long to keep it, in ms. */
  prop?: { kind: PropKind; ms: number } | null
}

/**
 * Decides how the buddy reacts to an event, or returns null to let it pass.
 * May be async: a reaction that resolves after a newer event has arrived is
 * dropped, so slow implementations never act on a stale screen.
 */
export interface Commentator {
  react(event: BuddyEvent): Reaction | null | Promise<Reaction | null>
}
