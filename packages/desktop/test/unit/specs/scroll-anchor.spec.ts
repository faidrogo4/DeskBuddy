import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  findBlockSpot,
  scrollDeltaForSpot,
  captureScrollAnchor,
  restoreScrollAnchor,
  ScrollAnchorKeeper,
  type BlockRect
} from '@/util/scrollAnchor'

describe('findBlockSpot', () => {
  const rects: BlockRect[] = [
    { top: 0, height: 100 },
    { top: 120, height: 50 },
    { top: 170, height: 200 }
  ]

  it('returns null for no blocks', () => {
    expect(findBlockSpot([], 0)).toBeNull()
  })

  it('finds the block under the edge and how far into it', () => {
    expect(findBlockSpot(rects, 220)).toEqual({ index: 2, fraction: 0.25, offset: 0 })
    expect(findBlockSpot(rects, 50)).toEqual({ index: 0, fraction: 0.5, offset: 0 })
  })

  it('anchors an edge in a gap to the next block, with the gap as offset', () => {
    expect(findBlockSpot(rects, 110)).toEqual({ index: 1, fraction: 0, offset: -10 })
  })

  it('anchors an edge above the first block to its top', () => {
    expect(findBlockSpot(rects, -20)).toEqual({ index: 0, fraction: 0, offset: -20 })
  })

  it('anchors an edge past the last block to its bottom', () => {
    expect(findBlockSpot(rects, 500)).toEqual({ index: 2, fraction: 1, offset: 130 })
  })

  it('handles thousands of blocks', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ top: i * 20, height: 20 }))
    expect(findBlockSpot(many, 40_010)).toEqual({ index: 2000, fraction: 0.5, offset: 0 })
  })
})

describe('scrollDeltaForSpot', () => {
  it('is zero when the spot is still at the edge', () => {
    expect(
      scrollDeltaForSpot({ top: -50, height: 200 }, { index: 0, fraction: 0.25, offset: 0 }, 0)
    ).toBe(0)
  })

  it('follows the block when it moved and changed height', () => {
    // Was a quarter of the way into the block. After rewrapping, the block
    // starts 300px lower and is half as tall.
    const delta = scrollDeltaForSpot(
      { top: 250, height: 100 },
      { index: 0, fraction: 0.25, offset: 0 },
      0
    )
    expect(delta).toBe(275)
  })
})

// A scroll container over stacked blocks whose heights depend on the width,
// standing in for a browser layout (jsdom lays nothing out).
class FakeLayout {
  width = 400
  height = 300
  scrollTop = 0
  readonly container: HTMLElement
  readonly root: HTMLElement
  readonly blocks: HTMLElement[] = []

  constructor(
    private readonly textLengths: number[],
    private readonly gap = 10,
    private readonly bottomPadding = 300
  ) {
    this.container = document.createElement('div')
    this.root = document.createElement('div')
    this.container.appendChild(this.root)
    document.body.appendChild(this.container)
    for (const length of textLengths) {
      const block = document.createElement('p')
      block.dataset.length = String(length)
      this.root.appendChild(block)
      this.blocks.push(block)
    }
    const layout = this
    Object.defineProperty(this.container, 'scrollTop', {
      get: () => layout.scrollTop,
      set: (value: number) => {
        layout.scrollTop = Math.max(0, Math.min(value, layout.maxScroll()))
      }
    })
    Object.defineProperty(this.container, 'clientWidth', { get: () => layout.width })
    Object.defineProperty(this.container, 'clientHeight', { get: () => layout.height })
    this.container.getBoundingClientRect = () => new DOMRect(0, 0, layout.width, layout.height)
    for (const [index, block] of this.blocks.entries()) {
      block.getBoundingClientRect = () => {
        const { top, height } = layout.blockBox(index)
        return new DOMRect(0, top - layout.scrollTop, layout.width, height)
      }
    }
  }

  // One line of 20px per 10 characters that fit across the width.
  blockHeight(index: number): number {
    const perLine = Math.max(1, Math.floor(this.width / 10))
    return Math.ceil(this.textLengths[index] / perLine) * 20
  }

  blockBox(index: number): { top: number; height: number } {
    let top = 0
    for (let i = 0; i < index; i++) top += this.blockHeight(i) + this.gap
    return { top, height: this.blockHeight(index) }
  }

  contentHeight(): number {
    const last = this.blockBox(this.blocks.length - 1)
    return last.top + last.height + this.bottomPadding
  }

  maxScroll(): number {
    return Math.max(0, this.contentHeight() - this.height)
  }

  resize(width: number, height = this.height): void {
    this.width = width
    this.height = height
    // The browser clamps the scroll offset to the new, shorter content.
    this.container.scrollTop = this.scrollTop
  }

  /** Index of the block at the top of the view and how far down it, in px. */
  topText(): { index: number; into: number } {
    for (let i = 0; i < this.blocks.length; i++) {
      const { top, height } = this.blockBox(i)
      if (top + height > this.scrollTop) return { index: i, into: this.scrollTop - top }
    }
    return { index: -1, into: 0 }
  }

  remove(): void {
    this.container.remove()
  }
}

describe('captureScrollAnchor / restoreScrollAnchor', () => {
  let layout: FakeLayout

  beforeEach(() => {
    layout = new FakeLayout(Array.from({ length: 200 }, (_, i) => 200 + (i % 7) * 90))
  })

  afterEach(() => layout.remove())

  it('keeps the same block at the top when a wider window shortens the file', () => {
    layout.container.scrollTop = layout.blockBox(150).top + 10
    const anchor = captureScrollAnchor(layout.container, layout.root)!
    expect(anchor.path).toEqual([150])

    layout.resize(1200)
    restoreScrollAnchor(layout.container, layout.root, anchor)

    expect(layout.topText().index).toBe(150)
  })

  it('keeps the same block at the top when a narrower window lengthens the file', () => {
    layout.container.scrollTop = layout.blockBox(40).top + 30
    const anchor = captureScrollAnchor(layout.container, layout.root)!

    layout.resize(200)
    restoreScrollAnchor(layout.container, layout.root, anchor)

    expect(layout.topText().index).toBe(40)
  })

  it('without the anchor, widening the window lands past the text (the bug)', () => {
    layout.container.scrollTop = layout.blockBox(190).top
    layout.resize(1600)
    expect(layout.topText().index).toBe(-1)
  })

  it('stays at the top of the file', () => {
    const anchor = captureScrollAnchor(layout.container, layout.root)!
    layout.resize(900)
    restoreScrollAnchor(layout.container, layout.root, anchor)
    expect(layout.scrollTop).toBe(0)
  })

  it('leaves the scroll position alone when the anchored block is gone', () => {
    layout.container.scrollTop = layout.blockBox(199).top
    const anchor = captureScrollAnchor(layout.container, layout.root)!
    layout.blocks[199].remove()
    layout.blocks[198].remove()
    const before = layout.scrollTop
    expect(restoreScrollAnchor(layout.container, layout.root, anchor)).toBe(false)
    expect(layout.scrollTop).toBe(before)
  })
})

describe('captureScrollAnchor with nested blocks', () => {
  it('descends into a list to anchor on the item at the top', () => {
    const container = document.createElement('div')
    const root = document.createElement('div')
    const list = document.createElement('ul')
    const items = Array.from({ length: 50 }, () => document.createElement('li'))
    list.append(...items)
    root.append(list)
    container.append(root)
    container.getBoundingClientRect = () => new DOMRect(0, 0, 400, 300)
    list.getBoundingClientRect = () => new DOMRect(0, -500, 400, 1000)
    items.forEach((item, i) => {
      item.getBoundingClientRect = () => new DOMRect(0, -500 + i * 20, 400, 20)
    })

    const anchor = captureScrollAnchor(container, root)!
    expect(anchor.path).toEqual([0, 25])
    expect(anchor.spot.fraction).toBe(0)
  })
})

describe('ScrollAnchorKeeper', () => {
  let observed: ResizeObserverCallback | null = null
  let layout: FakeLayout

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          observed = callback
        }
        observe() {}
        disconnect() {}
      }
    )
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0)
      return 0
    })
    layout = new FakeLayout(Array.from({ length: 120 }, (_, i) => 150 + (i % 5) * 120))
  })

  afterEach(() => {
    layout.remove()
    vi.unstubAllGlobals()
  })

  const fireResize = () => observed!([], {} as ResizeObserver)

  it('puts the same text back at the top after the window is resized', () => {
    const onResize = vi.fn()
    const keeper = new ScrollAnchorKeeper(layout.container, () => layout.root, onResize)
    fireResize() // ResizeObserver reports the first size on observe

    layout.container.scrollTop = layout.blockBox(100).top + 15
    keeper.capture()
    const before = layout.topText()

    layout.resize(1000)
    fireResize()

    expect(onResize).toHaveBeenCalledTimes(2)
    expect(layout.topText().index).toBe(before.index)
    keeper.disconnect()
  })

  it('ignores a scroll that lands between the resize and its callback', () => {
    const keeper = new ScrollAnchorKeeper(layout.container, () => layout.root)
    fireResize()
    layout.container.scrollTop = layout.blockBox(110).top
    keeper.capture()

    layout.resize(1400) // clamps scrollTop, which fires a scroll event
    keeper.capture()
    fireResize()

    expect(layout.topText().index).toBe(110)
    keeper.disconnect()
  })

  it('survives several resizes in a row', () => {
    const keeper = new ScrollAnchorKeeper(layout.container, () => layout.root)
    fireResize()
    layout.container.scrollTop = layout.blockBox(80).top + 5
    keeper.capture()

    for (const width of [900, 300, 1500, 600]) {
      layout.resize(width, 250 + (width % 7) * 10)
      fireResize()
      expect(layout.topText().index).toBe(80)
    }
    keeper.disconnect()
  })

  it('does nothing after reset until the new view is captured', () => {
    const keeper = new ScrollAnchorKeeper(layout.container, () => layout.root)
    fireResize()
    layout.container.scrollTop = layout.blockBox(60).top
    keeper.capture()
    keeper.reset()

    // A new document scrolled somewhere else, with no scroll event yet.
    layout.container.scrollTop = layout.blockBox(10).top
    layout.resize(800)
    fireResize()
    expect(layout.topText().index).not.toBe(60)
    keeper.disconnect()
  })

  it('skips a hidden container', () => {
    const keeper = new ScrollAnchorKeeper(layout.container, () => layout.root)
    fireResize()
    layout.container.scrollTop = layout.blockBox(30).top
    keeper.capture()
    layout.resize(0, 0)
    fireResize()
    layout.resize(700, 300)
    fireResize()
    expect(layout.topText().index).toBe(30)
    keeper.disconnect()
  })
})
