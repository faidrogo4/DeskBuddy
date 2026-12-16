import type { Bounds } from './brain'

// Where the speech bubble goes. It sits above the buddy's head when it fits,
// and is always kept whole inside the window: near the left or right edge it
// slides in toward the middle (the tail stays over the head), and when there
// is no room above the head, as when the buddy points at the top line of the
// editor, it opens under the buddy's feet instead.

/** Space kept between the bubble and the window's edges, in px. */
export const BUBBLE_MARGIN = 6
/** Widest the bubble gets, padding included, in px. */
export const BUBBLE_MAX_WIDTH = 218
/** Narrowest the bubble is squeezed to in a tiny window, in px. */
const BUBBLE_MIN_WIDTH = 90
/** From the top of the head to the bubble's bottom edge: room for the tail. */
const ABOVE_GAP = 14
/** From the feet to the top edge of a bubble shown underneath. */
const BELOW_GAP = 16
/** Keeps the tail off the bubble's rounded corners. */
const TAIL_INSET = 10

export interface BubbleInput {
  /** The buddy's feet, in window px. */
  x: number
  y: number
  /** The top of the buddy's head in window px, with any lift and hat included. */
  headTop: number
  /** The bubble's size in px. */
  width: number
  height: number
  bounds: Bounds
}

export interface BubblePlacement {
  /** The bubble's top-left corner, in window px. */
  left: number
  top: number
  /** Where the tail sits, in px from the bubble's left edge. */
  tailX: number
  /** True when the bubble opens under the buddy, tail pointing up. */
  below: boolean
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max)

/** How wide the bubble may get in a window with these bounds. */
export const bubbleMaxWidth = (bounds: Bounds): number =>
  Math.round(
    clamp(bounds.right - bounds.left - BUBBLE_MARGIN * 2, BUBBLE_MIN_WIDTH, BUBBLE_MAX_WIDTH)
  )

export const placeBubble = ({ x, y, headTop, width, height, bounds }: BubbleInput): BubblePlacement => {
  const minLeft = bounds.left + BUBBLE_MARGIN
  const maxLeft = Math.max(minLeft, bounds.right - BUBBLE_MARGIN - width)
  // Centred over the head, then pushed in from whichever edge it would cross.
  const left = clamp(x - width / 2, minLeft, maxLeft)

  const minTop = bounds.top + BUBBLE_MARGIN
  const maxTop = Math.max(minTop, bounds.bottom - BUBBLE_MARGIN - height)
  const above = headTop - ABOVE_GAP - height
  const below = above < minTop
  const top = clamp(below ? y + BELOW_GAP : above, minTop, maxTop)

  const tailX = clamp(x - left, TAIL_INSET, Math.max(TAIL_INSET, width - TAIL_INSET))
  return { left, top, tailX, below }
}

/** Which side of the head the emote icon goes on: the right unless that would leave the window. */
export const emoteOffset = (x: number, offset: number, width: number, bounds: Bounds): number =>
  x + offset + width + BUBBLE_MARGIN > bounds.right ? -offset - width : offset
