import type { TextStyle } from 'common/textStyles'
import type { TextStyleAction } from '@shared/types/ipc'
import { clearTextStyle, toggleTextStyle, type StyledEdit } from './textStyleToggle'

/**
 * `action` applied to the selection `start`–`end` of one line of Markdown, or
 * null when it names a slot the user has no style in.
 */
export const textStyleEdit = (
  raw: string,
  start: number,
  end: number,
  action: TextStyleAction,
  styles: readonly TextStyle[]
): StyledEdit | null => {
  if (action === 'clear') return clearTextStyle(raw, start, end)
  const style = styles[action.slot - 1]
  return style ? toggleTextStyle(raw, start, end, style.id) : null
}

// Blocks whose text is inline Markdown. Code, math, HTML and front matter keep
// their text literal, so a span there would be visible source, not styling.
const STYLABLE_BLOCKS = new Set([
  'paragraph.content',
  'atxheading.content',
  'setextheading.content',
  'table.cell.content'
])

/** The slice of a muya content block this needs. */
export interface StylableBlock {
  blockName: string
  text: string
  parent?: { blockName: string } | null
  domNode?: Node | null
  setCursor(begin: number, end: number, needUpdate?: boolean): void
  update?(): void
}

export interface SelectionLike {
  anchor: { offset: number; block: unknown }
  focus: { offset: number; block?: unknown }
  isSelectionInSameBlock: boolean
}

/** Whether `block` holds inline Markdown that text styles can apply to. */
export const isStylableBlock = (block: unknown): block is StylableBlock =>
  !!block && STYLABLE_BLOCKS.has((block as StylableBlock).blockName)

export interface StylableTarget {
  block: StylableBlock
  start: number
  end: number
}

/**
 * The block and raw offsets a text style would apply to, or null when the
 * selection spans blocks or sits in a block whose text is not inline Markdown.
 * A selection spanning blocks is left alone because a style cannot cross a
 * paragraph break.
 */
export const stylableTarget = (selection: SelectionLike | null | undefined): StylableTarget | null => {
  if (!selection?.isSelectionInSameBlock) return null
  const block = selection.anchor.block
  if (!isStylableBlock(block)) return null

  // An ATX heading's text starts with its `# ` marker, which must stay outside
  // any span or the line stops being a heading.
  const marker =
    block.parent?.blockName === 'atx-heading'
      ? (/^ {0,3}#{1,6}(?:\s+|$)/.exec(block.text)?.[0].length ?? 0)
      : 0
  return {
    block,
    start: Math.max(marker, Math.min(selection.anchor.offset, selection.focus.offset)),
    end: Math.max(marker, selection.anchor.offset, selection.focus.offset)
  }
}

/** Applies `action` to the WYSIWYG editor's selection. Returns whether the text changed. */
export const applyTextStyle = (
  selection: SelectionLike | null | undefined,
  action: TextStyleAction,
  styles: readonly TextStyle[]
): boolean => {
  const target = stylableTarget(selection)
  if (!target) return false
  const { block, start, end } = target
  const edit = textStyleEdit(block.text, start, end, action, styles)
  if (!edit) return false
  const changed = edit.text !== block.text
  if (changed) block.text = edit.text
  block.setCursor(edit.start, edit.end, true)
  return changed
}
