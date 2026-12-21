import type { Muya } from '@muyajs/core'
import { TEXT_STYLE_CLASS_PREFIX } from 'common/textStyles'
import {
  isStylableBlock,
  stylableTarget,
  type SelectionLike,
  type StylableBlock,
  type StylableTarget
} from './textStyleEdit'
import {
  besideTags,
  rangeTouchesTag,
  replaceStyledRange,
  splitStyleAt,
  styledSlice,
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
 *
 * Every edit that removes a selection reaching into a tag (typing, deleting,
 * Enter, cut, paste, IME composition) removes it here first, with
 * `replaceStyledRange`, so the editor only ever sees a caret. A selection
 * across blocks is left to the editor once any span at its ends is split
 * there, so the editor's cut falls between whole spans.
 */

type MuyaCursor = Parameters<Muya['setCursor']>[0]
type MuyaBlock = NonNullable<MuyaCursor['anchorBlock']>

interface GuardedEditor {
  domNode: HTMLElement
  editor: { clipboard: { cutHandler(): void } }
  getSelection(): SelectionLike | null
  setCursor(cursor: MuyaCursor): void
}

interface BlockEnd {
  block: StylableBlock
  offset: number
}

/**
 * The ends of a selection that spans blocks, in document order, when at least
 * one of them is in a block text styles apply to.
 */
const crossBlockEnds = (
  selection: SelectionLike | null
): { first: BlockEnd; last: BlockEnd; backward: boolean } | null => {
  if (!selection || selection.isSelectionInSameBlock) return null
  const anchor = { block: selection.anchor.block as StylableBlock, offset: selection.anchor.offset }
  const focus = { block: selection.focus.block as StylableBlock, offset: selection.focus.offset }
  if (!anchor.block?.domNode || !focus.block?.domNode) return null
  if (!isStylableBlock(anchor.block) && !isStylableBlock(focus.block)) return null
  const backward = !!(
    focus.block.domNode.compareDocumentPosition(anchor.block.domNode) & Node.DOCUMENT_POSITION_FOLLOWING
  )
  return backward
    ? { first: focus, last: anchor, backward }
    : { first: anchor, last: focus, backward }
}

// Keys that replace a selection: deletions, line breaks and typed characters.
const editsSelection = (event: KeyboardEvent): boolean =>
  event.key === 'Backspace' ||
  event.key === 'Delete' ||
  event.key === 'Enter' ||
  event.key === 'Process' ||
  (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey)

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

  /**
   * The editor removes a selection spanning blocks by keeping the first
   * block's text before it and the last block's text after it, so an end
   * inside a span would keep one of its tags. Close and reopen the span at
   * each such end first, so both cuts fall between whole spans.
   */
  const splitSpansAtSelectionEnds = (): void => {
    const ends = crossBlockEnds(editor.getSelection())
    if (!ends) return
    const { first, last, backward } = ends
    const split = (end: BlockEnd): BlockEnd => {
      const edit = isStylableBlock(end.block) ? splitStyleAt(end.block.text, end.offset) : null
      if (!edit) return end
      end.block.text = edit.text
      end.block.update?.()
      return { block: end.block, offset: edit.start }
    }
    const from = split(first)
    const to = split(last)
    if (from === first && to === last) return
    const [anchor, focus] = backward ? [to, from] : [from, to]
    // `StylableBlock` is the slice of a muya content block used here; these are those blocks.
    editor.setCursor({
      anchor: { offset: anchor.offset },
      focus: { offset: focus.offset },
      anchorBlock: anchor.block as unknown as MuyaBlock,
      focusBlock: focus.block as unknown as MuyaBlock
    })
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    // Keys can arrive before the selectionchange from the previous one, which
    // Chrome runs after queued input; snap here too so this key starts on an edge.
    snapSelection()
    if (BACKWARD_KEYS.has(event.key)) direction = 'backward'
    else if (FORWARD_KEYS.has(event.key)) direction = 'forward'
    if (event.isComposing) return
    if (editsSelection(event) && crossBlockEnds(editor.getSelection())) {
      splitSpansAtSelectionEnds()
      // The editor's keydown handling of a selection across blocks loses its
      // start once that start sits beside a span's hidden tag text (the cut
      // keeps nothing of the first block). Its beforeinput handler cuts, and
      // inserts any typed text, through the document instead, so send typing
      // and deletion that way.
      if (event.key !== 'Enter' && event.key !== 'Process') {
        event.stopPropagation()
        return
      }
      // A line break or an IME composition has no beforeinput path there: cut
      // now, and the editor then breaks the line, or the IME composes, at the
      // caret this leaves between whole spans.
      ;((window as any).__imeLog ||= []).push('keydown-cut ' + event.key)
      editor.editor.clipboard.cutHandler()
      return
    }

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

  /** The selection, when it is within one block and reaches into a style tag. */
  const selectionCuttingTag = (): StylableTarget | null => {
    const target = stylableTarget(editor.getSelection())
    if (!target || target.start === target.end) return null
    return rangeTouchesTag(target.block.text, target.start, target.end) ? target : null
  }

  // Typing over a selection that cuts a span would delete one of its tags.
  const onBeforeInput = (event: InputEvent): void => {
    if (event.inputType !== 'insertText' || !event.data || event.isComposing) return
    const target = selectionCuttingTag()
    if (!target) return
    event.preventDefault()
    apply(target.block, replaceStyledRange(target.block.text, target.start, target.end, event.data))
  }

  // An IME replaces the selection with what it composes, straight in the DOM,
  // and the editor reads the result back as text with half a tag gone. Remove
  // the selection first so the composition starts at a caret.
  const onCompositionStart = (): void => {
    // Normally cut on the IME's `Process` keydown; not every IME sends one.
    ;((window as any).__imeLog ||= []).push('compstart cross=' + !!crossBlockEnds(editor.getSelection()) + ' domCollapsed=' + document.getSelection()?.isCollapsed)
    if (crossBlockEnds(editor.getSelection())) {
      splitSpansAtSelectionEnds()
      editor.editor.clipboard.cutHandler()
      return
    }
    const target = selectionCuttingTag()
    if (target) apply(target.block, replaceStyledRange(target.block.text, target.start, target.end, ''))
  }

  // The editor's cut copies the selection, then deletes it as raw text. Keep
  // its copy (and `onCopy`'s fix to it) and do the delete here instead.
  const onCut = (event: ClipboardEvent): void => {
    splitSpansAtSelectionEnds()
    const target = selectionCuttingTag()
    if (!target) return
    event.preventDefault()
    // The editor listens on the document, so this keeps the cut from reaching it.
    event.stopPropagation()
    document.dispatchEvent(
      new ClipboardEvent('copy', { clipboardData: event.clipboardData, bubbles: true, cancelable: true })
    )
    apply(target.block, replaceStyledRange(target.block.text, target.start, target.end, ''))
  }

  // The editor copies a selection as its raw text, which here would hold one
  // tag of a span without the other. Runs after the editor's own listener.
  const onCopy = (event: ClipboardEvent): void => {
    const data = event.clipboardData
    if (!data) return
    const copied = data.getData('text/plain')
    const target = selectionCuttingTag()
    if (target) {
      const { block, start, end } = target
      // Only the plain copy is raw text; "Copy as HTML" has already rendered it.
      if (copied === block.text.slice(start, end)) {
        data.setData('text/plain', styledSlice(block.text, start, end))
      }
      return
    }
    // Across blocks the copy starts with the rest of the first block's text
    // and ends with the start of the last one's. Mend each part found as raw text.
    const ends = crossBlockEnds(editor.getSelection())
    if (!ends || !copied) return
    const { first, last } = ends
    let mended = copied
    if (isStylableBlock(first.block)) {
      const { text } = first.block
      const raw = text.slice(first.offset)
      if (mended.startsWith(raw)) {
        mended = styledSlice(text, first.offset, text.length) + mended.slice(raw.length)
      }
    }
    if (isStylableBlock(last.block)) {
      const { text } = last.block
      const raw = text.slice(0, last.offset)
      const at = mended.lastIndexOf(raw)
      if (raw && at !== -1 && !mended.slice(at + raw.length).trim()) {
        mended = mended.slice(0, at) + styledSlice(text, 0, last.offset) + mended.slice(at + raw.length)
      }
    }
    if (mended !== copied) data.setData('text/plain', mended)
  }

  // Leave the editor a caret to paste at, and when the paste brings line
  // breaks, a caret between whole spans so the new paragraphs don't cut one.
  const onPaste = (event: ClipboardEvent): void => {
    splitSpansAtSelectionEnds()
    const target = stylableTarget(editor.getSelection())
    if (!target) return
    const { block, start, end } = target
    const multiline = /[\r\n]/.test(event.clipboardData?.getData('text/plain') ?? '')
    let edit: StyledEdit | null =
      start !== end && (multiline || rangeTouchesTag(block.text, start, end))
        ? replaceStyledRange(block.text, start, end, '')
        : null
    if (multiline) edit = splitStyleAt(edit?.text ?? block.text, edit?.start ?? start) ?? edit
    if (edit) apply(block, edit)
  }

  document.addEventListener('selectionchange', onSelectionChange)
  document.addEventListener('copy', onCopy)
  root.addEventListener('beforeinput', onBeforeInput, true)
  root.addEventListener('compositionstart', onCompositionStart, true)
  root.addEventListener('cut', onCut, true)
  root.addEventListener('paste', onPaste, true)
  root.addEventListener('mousedown', onMouseDown, true)
  // Capture, so this runs before the editor's own keydown handling on the same element.
  root.addEventListener('keydown', onKeyDown, true)
  for (const t of ['compositionupdate', 'compositionend', 'beforeinput', 'input']) {
    root.addEventListener(t, (e: any) => {
      const p = document.querySelector('span.mu-paragraph-content')
      ;((window as any).__imeLog ||= []).push(t + ' data=' + JSON.stringify(e.data) + ' it=' + e.inputType + ' comp=' + e.isComposing + ' dom=' + JSON.stringify(p?.textContent) + ' txt=' + JSON.stringify((p as any)?.__MUYA_BLOCK__?.text))
    }, true)
  }
  return () => {
    document.removeEventListener('selectionchange', onSelectionChange)
    document.removeEventListener('copy', onCopy)
    root.removeEventListener('mousedown', onMouseDown, true)
    root.removeEventListener('keydown', onKeyDown, true)
    root.removeEventListener('beforeinput', onBeforeInput, true)
    root.removeEventListener('compositionstart', onCompositionStart, true)
    root.removeEventListener('cut', onCut, true)
    root.removeEventListener('paste', onPaste, true)
    delete root.dataset.textStyleCaret
  }
}
