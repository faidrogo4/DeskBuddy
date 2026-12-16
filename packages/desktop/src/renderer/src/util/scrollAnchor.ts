// Keeps the same text at the top of a scrolled editor when its width changes.
//
// A scroll position in pixels stops pointing at the same text once a resize
// rewraps the lines above it: a wider window makes the document shorter, so the
// old `scrollTop` lands further down the text, or past its end into the blank
// space below the last line. Instead we remember which block sits at the top of
// the view and how far into it, and scroll back to that spot after the resize.

export interface BlockRect {
  top: number
  height: number
}

/** A spot in a list of stacked blocks, found from the view's top edge. */
export interface BlockSpot {
  index: number
  /** Share of the block's height that lies above the view's top edge, 0 to 1. */
  fraction: number
  /**
   * Pixels from that point in the block to the view's top edge. Non-zero only
   * when the edge falls in a gap between blocks or past the last one.
   */
  offset: number
}

/**
 * The block at the view's top edge. `rects` must be in document order and
 * stacked top to bottom, sharing a coordinate space with `viewTop`.
 */
export function findBlockSpot(rects: ReadonlyArray<BlockRect>, viewTop: number): BlockSpot | null {
  if (rects.length === 0) return null
  // Binary search for the first block whose bottom is below the edge; a
  // checklist or table can hold thousands of rows, and this runs on scroll.
  let low = 0
  let high = rects.length - 1
  if (rects[high].top + rects[high].height <= viewTop) {
    low = high
  } else {
    while (low < high) {
      const mid = (low + high) >> 1
      if (rects[mid].top + rects[mid].height > viewTop) high = mid
      else low = mid + 1
    }
  }
  const rect = rects[low]
  const fraction =
    rect.height > 0 ? Math.min(1, Math.max(0, (viewTop - rect.top) / rect.height)) : 0
  return { index: low, fraction, offset: viewTop - (rect.top + fraction * rect.height) }
}

/** How far to scroll so the spot that was at the view's top edge is there again. */
export function scrollDeltaForSpot(rect: BlockRect, spot: BlockSpot, viewTop: number): number {
  return rect.top + spot.fraction * rect.height + spot.offset - viewTop
}

export interface ScrollAnchor {
  /** Child indexes from the root down to the block at the top of the view. */
  path: number[]
  spot: BlockSpot
}

// Elements that stack their children vertically; descending into them pins the
// anchor to a list item or table row instead of a whole list or table.
const STACKING_TAGS = new Set([
  'DIV',
  'P',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'SECTION',
  'FIGURE',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'DETAILS',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'HR',
  'PRE'
])

const stackedChildren = (el: Element): Element[] =>
  Array.from(el.children).filter((child) => STACKING_TAGS.has(child.tagName))

// Rects are fractional, so allow rounding error.
const isInside = (spot: BlockSpot): boolean => Math.abs(spot.offset) < 0.5

const rectOf = (el: Element): BlockRect => {
  const { top, height } = el.getBoundingClientRect()
  return { top, height }
}

/** The anchor for the text at the top of `container`, which scrolls `root`'s blocks. */
export function captureScrollAnchor(container: HTMLElement, root: Element): ScrollAnchor | null {
  const viewTop = container.getBoundingClientRect().top
  const path: number[] = []
  let blocks = stackedChildren(root)
  let spot = findBlockSpot(blocks.map(rectOf), viewTop)
  if (!spot) return null
  path.push(spot.index)
  // Descend only while the edge is inside the block: a spot in a gap or past
  // the end is already as exact as it gets.
  for (;;) {
    if (!isInside(spot)) break
    const children = stackedChildren(blocks[spot.index])
    const inner = findBlockSpot(children.map(rectOf), viewTop)
    if (!inner || !isInside(inner)) break
    blocks = children
    spot = inner
    path.push(inner.index)
  }
  return { path, spot }
}

/**
 * Scrolls `container` so the anchored text is back at its top edge. Returns
 * false when the anchored block is gone, leaving the scroll position alone.
 */
export function restoreScrollAnchor(
  container: HTMLElement,
  root: Element,
  anchor: ScrollAnchor
): boolean {
  let el: Element | undefined = root
  for (const index of anchor.path) {
    el = el ? stackedChildren(el)[index] : undefined
    if (!el) return false
  }
  const viewTop = container.getBoundingClientRect().top
  const delta = scrollDeltaForSpot(rectOf(el), anchor.spot, viewTop)
  if (Math.abs(delta) >= 1) container.scrollTop += delta
  return true
}

/**
 * Watches `container`'s size and keeps the text at its top in place when the
 * size changes. Call `capture()` whenever the view settles (after a scroll or
 * an edit) so the anchor stays current.
 */
export class ScrollAnchorKeeper {
  private anchor: ScrollAnchor | null = null
  private width = -1
  private height = -1
  private captureFrame = 0
  private readonly observer: ResizeObserver

  /**
   * @param onResize runs on every size change before the anchor is restored,
   * for an editor that must re-measure itself first (CodeMirror's `refresh`).
   */
  constructor(
    private readonly container: HTMLElement,
    private readonly getRoot: () => Element | null,
    private readonly onResize?: () => void
  ) {
    this.observer = new ResizeObserver(() => this.handleResize())
    this.observer.observe(container)
  }

  /** Record the text at the top of the view, at most once per frame. */
  capture = (): void => {
    if (this.captureFrame) return
    this.captureFrame = requestAnimationFrame(() => {
      this.captureFrame = 0
      this.captureNow()
    })
  }

  captureNow(): void {
    const { clientWidth, clientHeight } = this.container
    // A scroll event can land between the resize's layout and our observer
    // callback (the browser clamping `scrollTop`); the anchor must still
    // describe the view from before the resize.
    if (this.width >= 0 && (clientWidth !== this.width || clientHeight !== this.height)) return
    this.width = clientWidth
    this.height = clientHeight
    const root = this.getRoot()
    this.anchor = root ? captureScrollAnchor(this.container, root) : null
  }

  /** Forget the anchor, as when a different document is loaded. */
  reset(): void {
    this.anchor = null
    this.width = -1
    this.height = -1
  }

  handleResize(): void {
    this.onResize?.()
    const { clientWidth, clientHeight } = this.container
    if (clientWidth === 0 || clientHeight === 0) return // hidden, e.g. under source mode
    const root = this.getRoot()
    if (this.anchor && root) restoreScrollAnchor(this.container, root, this.anchor)
    this.width = clientWidth
    this.height = clientHeight
    if (root) this.anchor = captureScrollAnchor(this.container, root)
  }

  disconnect(): void {
    this.observer.disconnect()
    if (this.captureFrame) cancelAnimationFrame(this.captureFrame)
    this.captureFrame = 0
  }
}
