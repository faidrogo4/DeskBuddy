import { TEXT_STYLE_CLASS_PREFIX } from 'common/textStyles'
import { stylableTarget, type SelectionLike, type StylableBlock } from './textStyleEdit'
import {
  besideTags,
  rangeTouchesTag,
  replaceStyledRange,
  splitStyleAt,
  textStyleAt,
  wordRange,
  type StyledEdit
} from './textStyleToggle'

/**
 * Keeps editing around named text styles from breaking their tags.
 *
 * A style span's tags are in the block's text but drawn at zero size (see
 * assets/styles/textStyles.css). Left to the browser, the caret steps through
 * them one invisible character at a time, Backspace deletes a tag's `>`, and
 * Enter splits a span between two paragraphs, leaving raw HTML on screen.
 * Pasting, cutting and IME composition over a selection that cuts a span are
 * left to the editor.
 */

interface GuardedEditor {
  domNode: HTMLElement
  getSelection(): SelectionLike | null
}

type Direction = 'backward' | 'forward' | 'nearest'

const BACKWARD_KEYS = new Set(['ArrowLeft', 'ArrowUp', 'Home', 'PageUp', 'Backspace'])
const FORWARD_KEYS = new Set(['ArrowRight', 'ArrowDown', 'End', 'PageDown', 'Delete'])

const isStyledElement = (el: Element | null): boolean =>
  !!el &&
  el.classList.contains('mu-raw-html') &&
  [...el.classList].some((name) => name.startsWith(TEXT_STYLE_CLASS_PREFIX))

/** Whether `node` is the text of a style span's open or close tag. */
const isTagText = (node: Node | null): node is Text => {
  const marker = node?.nodeType === Node.TEXT_NODE ? node.parentElement : null
  return (
    !!marker &&
    marker.classList.contains('mu-output-remove') &&
    (isStyledElement(marker.nextElementSibling) || isStyledElement(marker.previousElementSibling))
  )
}

/** A selection end moved out of tag text to the tag's edge, or null if it is not inside one. */
const snapped = (node: Node | null, offset: number, direction: Direction): number | null => {
  if (!isTagText(node)) return null
  const { length } = node.data
  if (offset <= 0 || offset >= length) return null
  if (direction === 'backward') return 0
  if (direction === 'forward') return length
  return offset < length / 2 ? 0 : length
}

const apply = (block: StylableBlock, edit: StyledEdit): void => {
  block.text = edit.text
  block.setCursor(edit.start, edit.end, true)
}

/**
 * Starts guarding `editor`. Also sets `data-text-style-caret` on its root to
 * the style the caret is typing in, which the text style sheet colours the
 * caret by. Returns a function that stops it.
 */
export const attachTextStyleGuard = (editor: GuardedEditor): (() => void) => {
  const root = editor.domNode
  let direction: Direction = 'nearest'

  /** Moves selection ends out of tag text. Returns whether it moved them. */
  const snapSelection = (): boolean => {
    const selection = document.getSelection()
    if (!selection?.anchorNode || !selection.focusNode || !root.contains(selection.anchorNode)) return false
    const { anchorNode, anchorOffset, focusNode, focusOffset } = selection
    const anchorTo = snapped(anchorNode, anchorOffset, direction)
    const focusTo = snapped(focusNode, focusOffset, direction)
    if (anchorTo === null && focusTo === null) return false
    selection.setBaseAndExtent(anchorNode, anchorTo ?? anchorOffset, focusNode, focusTo ?? focusOffset)
    return true
  }

  const onSelectionChange = (): void => {
    const selection = document.getSelection()
    if (!selection?.anchorNode || !root.contains(selection.anchorNode)) return
    // Moving the selection fires selectionchange again, which then finds both ends on an edge.
    if (snapSelection()) return
    const target = stylableTarget(editor.getSelection())
    const style = target && target.start === target.end ? textStyleAt(target.block.text, target.start) : null
    if (style) root.dataset.textStyleCaret = style
    else delete root.dataset.textStyleCaret
  }

  const onMouseDown = (): void => {
    direction = 'nearest'
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    // Keys can arrive before the selectionchange from the previous one, which
    // Chrome runs after queued input; snap here too so this key starts on an edge.
    snapSelection()
    if (BACKWARD_KEYS.has(event.key)) direction = 'backward'
    else if (FORWARD_KEYS.has(event.key)) direction = 'forward'
    if (event.isComposing) return

    const isDelete = event.key === 'Backspace' || event.key === 'Delete'
    const isBreak = event.key === 'Enter' && !event.shiftKey
    if (!isDelete && !isBreak) return
    const target = stylableTarget(editor.getSelection())
    if (!target) return
    const { block } = target
    const backward = event.key === 'Backspace'

    let edit: StyledEdit | null = null
    if (target.start !== target.end) {
      if (rangeTouchesTag(block.text, target.start, target.end)) {
        edit = replaceStyledRange(block.text, target.start, target.end, '')
      }
    } else if (isDelete && (event.ctrlKey || event.altKey || event.metaKey)) {
      const [start, end] = wordRange(block.text, target.start, backward ? 'backward' : 'forward')
      if (rangeTouchesTag(block.text, start, end)) edit = replaceStyledRange(block.text, start, end, '')
    } else if (isDelete) {
      // Move the caret past the tags and let the editor delete from there.
      const to = besideTags(block.text, target.start, backward ? 'backward' : 'forward')
      if (to !== null) block.setCursor(to, to)
      return
    }

    if (isDelete) {
      if (!edit) return
      event.preventDefault()
      event.stopImmediatePropagation()
      apply(block, edit)
      return
    }

    // Enter: leave a whole span on each side of the break, then let the editor split there.
    const text = edit?.text ?? block.text
    const caret = edit?.start ?? target.start
    const split = splitStyleAt(text, caret) ?? edit
    if (split) apply(block, split)
  }

  // Typing over a selection that cuts a span would delete one of its tags.
  const onBeforeInput = (event: InputEvent): void => {
    if (event.inputType !== 'insertText' || !event.data || event.isComposing) return
    const target = stylableTarget(editor.getSelection())
    if (!target || target.start === target.end) return
    if (!rangeTouchesTag(target.block.text, target.start, target.end)) return
    event.preventDefault()
    apply(target.block, replaceStyledRange(target.block.text, target.start, target.end, event.data))
  }

  document.addEventListener('selectionchange', onSelectionChange)
  root.addEventListener('beforeinput', onBeforeInput, true)
  root.addEventListener('mousedown', onMouseDown, true)
  // Capture, so this runs before the editor's own keydown handling on the same element.
  root.addEventListener('keydown', onKeyDown, true)
  return () => {
    document.removeEventListener('selectionchange', onSelectionChange)
    root.removeEventListener('mousedown', onMouseDown, true)
    root.removeEventListener('keydown', onKeyDown, true)
    root.removeEventListener('beforeinput', onBeforeInput, true)
    delete root.dataset.textStyleCaret
  }
}
