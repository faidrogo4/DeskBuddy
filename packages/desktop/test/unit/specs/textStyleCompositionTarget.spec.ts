import { describe, expect, it } from 'vitest'
import { compositionTarget } from '@/util/textStyleGuard'

// The DOM muya renders for `Call the <span class="textstyle-…">plumber</span> now`
// while the caret is next to the span (tag text is drawn at zero size).
const render = (before: string, after: string): HTMLElement => {
  const block = document.createElement('span')
  block.innerHTML =
    (before ? `<span class="mu-plain-text">${before}</span>` : '') +
    '<span class="mu-html-tag mu-output-remove">&lt;span class="textstyle-green"&gt;</span>' +
    '<span class="mu-inline-rule mu-raw-html textstyle-green"><span class="mu-plain-text">plumber</span></span>' +
    '<span class="mu-html-tag mu-output-remove">&lt;/span&gt;</span>' +
    (after ? `<span class="mu-plain-text">${after}</span>` : '')
  document.body.append(block)
  return block
}

const text = (el: Element | null | undefined): Text => el?.firstChild as Text

describe('compositionTarget', () => {
  it('moves a composition at the end of a close tag into the plain text after the span', () => {
    const block = render('Call the ', ' now')
    const [, close] = block.querySelectorAll('.mu-output-remove')
    const target = compositionTarget(text(close), text(close).length, block)
    expect(target).toEqual({ parent: block, before: close.nextSibling })
  })

  it('does the same for a caret at the start of the text after the span', () => {
    const block = render('Call the ', ' now')
    const after = block.lastElementChild
    const target = compositionTarget(text(after), 0, block)
    expect(target?.parent).toBe(block)
    expect(target?.before).toBe(after)
  })

  it('moves a composition at the end of an open tag to the start of the styled text', () => {
    const block = render('Call the ', ' now')
    const [open] = block.querySelectorAll('.mu-output-remove')
    const styled = block.querySelector('.mu-raw-html')
    expect(compositionTarget(text(open), text(open).length, block)).toEqual({
      parent: styled,
      before: styled?.firstChild
    })
  })

  it('moves a composition ahead of a span that starts the block out of its open tag', () => {
    const block = render('', ' now')
    const [open] = block.querySelectorAll('.mu-output-remove')
    expect(compositionTarget(text(open), 0, block)).toEqual({ parent: block, before: open })
  })

  it('leaves compositions that already show alone', () => {
    const block = render('Call the ', ' now')
    const [open, close] = block.querySelectorAll('.mu-output-remove')
    // Ahead of the open tag, after plain text: Chromium composes in that text.
    expect(compositionTarget(text(open), 0, block)).toBeNull()
    // Inside the span before its close tag: composes at the end of the styled text.
    expect(compositionTarget(text(close), 0, block)).toBeNull()
    expect(compositionTarget(text(block.firstElementChild), 4, block)).toBeNull()
    expect(compositionTarget(text(block.querySelector('.mu-raw-html .mu-plain-text')), 3, block)).toBeNull()
  })
})
