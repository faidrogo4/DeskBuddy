// Pixel-art sprites for the desk buddy. A sprite is composed from layers
// (body, eyes, mouth, arms, legs, extras) so any expression can pair with any
// pose without drawing every combination by hand. Grids face right; the
// renderer mirrors them for a left-facing buddy.

/**
 * Palette slot a pixel is painted with. Only `body` follows the user's chosen
 * color directly; `highlight` and `shade` are derived from it, the rest are
 * fixed so the face stays readable on any body color.
 */
export type PixelRole =
  | 'body'
  | 'highlight'
  | 'shade'
  | 'ink'
  | 'blush'
  | 'tongue'
  | 'drop'
  | 'hat'
  | 'hatStripe'
  | 'frame'
  | 'lens'
  // Fixed colors for the characters' items.
  | 'white'
  | 'navy'
  | 'gold'
  | 'pencil'
  | 'tan'
  | 'red'
  | 'leaf'
  | 'leafDark'
  | 'steel'
  | 'steelDark'
  | 'screen'
  | 'pink'
  | 'purple'
  | 'cream'
  | 'creamShade'
  | 'felt'
  | 'feltBand'
  | 'clay'
  | 'clayDark'
  | 'inkCloud'
  | 'sac'
  | 'goldDark'
  | 'purpleDark'

export type EyeKind =
  | 'open'
  | 'blink'
  | 'happy'
  | 'squint'
  | 'wide'
  | 'dizzy'
  | 'lidded'
export type MouthKind = 'none' | 'smile' | 'laugh' | 'o' | 'flat' | 'wobble'
export type ArmKind = 'down' | 'up' | 'wave' | 'out' | 'point' | 'shrug'
/**
 * Something the buddy wears or holds. Props are drawn in the same grid as the
 * body, so they tilt and mirror with it; a hat may reach above row 0. Each
 * character draws only its own items (see `Species.kit`); `partyHat` and
 * `glasses` double as the generic "celebrate" and "read" props that reactions
 * ask for, which each character swaps for its own item.
 */
export type PropKind =
  | 'partyHat'
  | 'glasses'
  // Inky the octopus
  | 'captainHat'
  | 'mug'
  | 'pencils'
  | 'inkSquirt'
  // Pip the frog
  | 'lilyUmbrella'
  | 'crown'
  | 'fly'
  | 'croak'
  // Mochi the cat
  | 'yarn'
  | 'laptop'
  | 'sunglasses'
  | 'pillow'
  // Sprout the cactus
  | 'cowboyHat'
  | 'wateringCan'
  | 'bloom'
export type LegKind = 'stand' | 'stepLeft' | 'stepRight' | 'dangle' | 'tuck'

export interface Pose {
  eyes: EyeKind
  /** Pupil offset in pixels toward what the buddy is looking at: -1 left, 1 right (before mirroring). */
  lookX: -1 | 0 | 1
  /** -1 looks up. */
  lookY: -1 | 0
  mouth: MouthKind
  arms: ArmKind
  /** Alternates the raised arm while waving. */
  armPhase: 0 | 1
  legs: LegKind
  blush: boolean
  sweat: boolean
  /** Antenna tips lean outward (0) or inward (1); alternating reads as a bounce. */
  antennaPhase: 0 | 1
  prop: PropKind | null
}

export type Pixel = readonly [x: number, y: number, role: PixelRole]

/**
 * Which items a character uses when. Reactions ask for `partyHat` (a list is
 * done) and `glasses` (reading); a character wears its own `celebrate` and
 * `read` items instead. `idle` items pop up now and then on their own.
 */
export interface ItemKit {
  celebrate: PropKind
  read: PropKind
  /** Shown while asleep, if any. */
  sleep: PropKind | null
  idle: readonly PropKind[]
  /** Items that only flash up (a squirt of ink), with the longest they show, in ms. */
  brief: Partial<Record<PropKind, number>>
}

export interface Species {
  id: string
  /** Grid size in pixels. */
  width: number
  height: number
  compose: (pose: Pose) => Pixel[]
  kit: ItemKit
}

/** The item a character actually wears when `prop` is asked for. */
export const kitItem = (kit: ItemKit, prop: PropKind): PropKind =>
  prop === 'partyHat' ? kit.celebrate : prop === 'glasses' ? kit.read : prop

/**
 * How many pixels the tallest part of a frame (a hat, say) rises above the
 * top row of the grid; 0 when nothing does.
 */
export const headroom = (pixels: readonly Pixel[]): number => {
  let top = 0
  for (const [, y] of pixels) if (y < top) top = y
  return top < 0 ? -top : 0
}

const ROLE_BY_CHAR: Record<string, PixelRole> = {
  B: 'body',
  H: 'highlight',
  S: 'shade',
  E: 'ink',
  C: 'blush',
  R: 'tongue',
  D: 'drop',
  W: 'white',
  N: 'navy',
  G: 'gold',
  Y: 'pencil',
  T: 'tan',
  X: 'red',
  L: 'leaf',
  l: 'leafDark',
  M: 'steel',
  m: 'steelDark',
  Q: 'screen',
  P: 'pink',
  U: 'purple',
  A: 'cream',
  a: 'creamShade',
  F: 'felt',
  f: 'feltBand',
  K: 'clay',
  k: 'clayDark',
  I: 'inkCloud',
  V: 'sac',
  g: 'goldDark',
  u: 'purpleDark'
}

/**
 * Turns rows of characters into pixels, offset by (dx, dy). `.` and spaces
 * are transparent; every other character must be a key of ROLE_BY_CHAR.
 */
export const stamp = (rows: readonly string[], dx = 0, dy = 0): Pixel[] => {
  const pixels: Pixel[] = []
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const role = ROLE_BY_CHAR[row.charAt(x)]
      if (role) pixels.push([x + dx, y + dy, role])
    }
  })
  return pixels
}

export const at = (role: PixelRole, ...points: Array<[number, number]>): Pixel[] =>
  points.map(([x, y]) => [x, y, role] as const)

/** Moves pixels by (dx, dy). */
export const shift = (pixels: readonly Pixel[], dx: number, dy: number): Pixel[] =>
  pixels.map(([x, y, role]) => [x + dx, y + dy, role] as const)

// ---------------------------------------------------------------------------
// "Buddy": a round little critter with two antennae. 16 × 14 grid; the body
// spans x 2–13 and rows 2–10, so pairs of features mirror around x = 7.5.
// ---------------------------------------------------------------------------

const BUDDY_ANTENNA: Record<0 | 1, string[]> = {
  0: ['...BB......BB...', '....S......S....'],
  1: ['....BB....BB....', '....S......S....']
}

const BUDDY_BODY = [
  '...BBBBBBBBBB...',
  '..BHHBBBBBBBBB..',
  '..BHBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '...SSSSSSSSSS...'
]

export const buddyEyes = (kind: EyeKind, lookX: number, lookY: number): Pixel[] => {
  switch (kind) {
    case 'open':
      return at(
        'ink',
        [4 + lookX, 5 + lookY],
        [5 + lookX, 5 + lookY],
        [4 + lookX, 6 + lookY],
        [5 + lookX, 6 + lookY],
        [10 + lookX, 5 + lookY],
        [11 + lookX, 5 + lookY],
        [10 + lookX, 6 + lookY],
        [11 + lookX, 6 + lookY]
      )
    case 'blink':
      return at('ink', [4, 6], [5, 6], [10, 6], [11, 6])
    case 'happy':
      return at('ink', [3, 6], [4, 5], [5, 5], [6, 6], [9, 6], [10, 5], [11, 5], [12, 6])
    case 'squint':
      return at('ink', [4, 4], [5, 5], [4, 6], [11, 4], [10, 5], [11, 6])
    case 'wide':
      return at(
        'ink',
        [4, 4], [5, 4], [4, 5], [5, 5], [4, 6], [5, 6],
        [10, 4], [11, 4], [10, 5], [11, 5], [10, 6], [11, 6]
      )
    case 'dizzy':
      return at(
        'ink',
        [3, 4], [5, 4], [4, 5], [3, 6], [5, 6],
        [10, 4], [12, 4], [11, 5], [10, 6], [12, 6]
      )
    case 'lidded':
      return [
        ...at('shade', [4, 5], [5, 5], [10, 5], [11, 5]),
        ...at('ink', [4 + lookX, 6], [5 + lookX, 6], [10 + lookX, 6], [11 + lookX, 6])
      ]
  }
}

export const buddyMouth = (kind: MouthKind): Pixel[] => {
  switch (kind) {
    case 'none':
      return []
    case 'smile':
      return at('ink', [6, 8], [7, 9], [8, 9], [9, 8])
    case 'laugh':
      return [...at('ink', [6, 8], [7, 8], [8, 8], [9, 8]), ...at('tongue', [7, 9], [8, 9])]
    case 'o':
      return at('ink', [7, 8], [8, 8], [7, 9], [8, 9])
    case 'flat':
      return at('ink', [7, 9], [8, 9])
    case 'wobble':
      return at('ink', [6, 9], [7, 8], [8, 9], [9, 8])
  }
}

export const buddyArms = (kind: ArmKind, phase: 0 | 1): Pixel[] => {
  const leftDown: Array<[number, number]> = [[1, 7], [1, 8]]
  const rightDown: Array<[number, number]> = [[14, 7], [14, 8]]
  switch (kind) {
    case 'down':
      return at('body', ...leftDown, ...rightDown)
    case 'up':
      return at('body', [1, 2], [1, 3], [1, 4], [14, 2], [14, 3], [14, 4])
    case 'wave':
      return at(
        'body',
        ...leftDown,
        ...(phase === 0
          ? ([[14, 2], [14, 3], [14, 4]] as Array<[number, number]>)
          : ([[15, 2], [15, 3], [14, 4]] as Array<[number, number]>))
      )
    case 'out':
      return at('body', [0, 5], [1, 6], [15, 5], [14, 6])
    case 'point':
      // The arm on the side the buddy faces, held straight out.
      return at('body', ...leftDown, [14, 6], [15, 6])
    case 'shrug':
      return at('body', [1, 7], [0, 6], [0, 5], [14, 7], [15, 6], [15, 5])
  }
}

// The hat sits between the antennae and rises above the grid (negative rows).
const PARTY_HAT: Pixel[] = [
  ...at('hatStripe', [7, -4], [8, -4]),
  ...at('hat', [7, -3], [8, -3]),
  ...at('hatStripe', [7, -2], [8, -2]),
  ...at('hat', [6, -1], [7, -1], [8, -1], [9, -1]),
  ...at('hatStripe', [6, 0], [7, 0], [8, 0], [9, 0]),
  ...at('hat', [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1])
]

export const GLASSES_LENSES = at('lens', [4, 5], [5, 5], [4, 6], [5, 6], [10, 5], [11, 5], [10, 6], [11, 6])
export const GLASSES_FRAME = at(
  'frame',
  [3, 4], [4, 4], [5, 4], [6, 4], [9, 4], [10, 4], [11, 4], [12, 4],
  [3, 5], [6, 5], [9, 5], [12, 5], [3, 6], [6, 6], [9, 6], [12, 6],
  [3, 7], [4, 7], [5, 7], [6, 7], [9, 7], [10, 7], [11, 7], [12, 7],
  [7, 5], [8, 5]
)

export const buddyLegs = (kind: LegKind): Pixel[] => {
  switch (kind) {
    case 'stand':
      return stamp(['.....S....S.....', '.....SS...SS....'], 0, 11)
    case 'stepLeft':
      return stamp(['.....SS...S.....', '..........SS....'], 0, 11)
    case 'stepRight':
      return stamp(['.....S....SS....', '.....SS.........'], 0, 11)
    case 'dangle':
      return stamp(['.....S....S.....', '.....S....S.....', '.....S....S.....'], 0, 11)
    case 'tuck':
      return stamp(['...SS......SS...'], 0, 11)
  }
}

/** An item drawn in up to three layers around the body and face. */
export interface ItemArt {
  /** Under the body (a pillow to lean on). */
  behind?: Pixel[]
  /** Under the eyes, so any eye shape shows through (glasses lenses). */
  under?: Pixel[]
  /** Over everything but sweat (hats, things held up). */
  front?: Pixel[]
}

export interface CharacterParts {
  id: string
  /** The body, head and anything else that doesn't depend on the pose's limbs or face. */
  body: (pose: Pose) => Pixel[]
  legs: (kind: LegKind, pose: Pose) => Pixel[]
  arms: (kind: ArmKind, phase: 0 | 1) => Pixel[]
  /** Rows to move Buddy's eyes and mouth by, so the same expressions fit every face. */
  eyeDy: number
  mouthDy: number
  blush: Pixel[]
  sweat: Pixel[]
  items: Partial<Record<PropKind, ItemArt>>
  kit: ItemKit
}

/**
 * Builds a species from its parts. Layers, bottom to top: items behind, body,
 * legs, arms, blush, items under the eyes, eyes, mouth, items in front, sweat.
 */
export const makeSpecies = (parts: CharacterParts): Species => ({
  id: parts.id,
  width: 16,
  height: 14,
  kit: parts.kit,
  compose: (pose: Pose): Pixel[] => {
    const item = pose.prop ? parts.items[pose.prop] : undefined
    const pixels: Pixel[] = [
      ...(item?.behind ?? []),
      ...parts.body(pose),
      ...parts.legs(pose.legs, pose),
      ...parts.arms(pose.arms, pose.armPhase)
    ]
    if (pose.blush) pixels.push(...parts.blush)
    if (item?.under) pixels.push(...item.under)
    pixels.push(...shift(buddyEyes(pose.eyes, pose.lookX, pose.lookY), 0, parts.eyeDy))
    pixels.push(...shift(buddyMouth(pose.mouth), 0, parts.mouthDy))
    if (item?.front) pixels.push(...item.front)
    if (pose.sweat) pixels.push(...parts.sweat)
    return pixels
  }
})

/** Glasses on a face whose eyes sit `eyeDy` rows below Buddy's. */
export const glassesAt = (eyeDy: number): ItemArt => ({
  under: shift(GLASSES_LENSES, 0, eyeDy),
  front: shift(GLASSES_FRAME, 0, eyeDy)
})

export const BUDDY: Species = makeSpecies({
  id: 'buddy',
  body: (pose) => [...stamp(BUDDY_ANTENNA[pose.antennaPhase]), ...stamp(BUDDY_BODY, 0, 2)],
  legs: (kind) => buddyLegs(kind),
  arms: buddyArms,
  eyeDy: 0,
  mouthDy: 0,
  blush: at('blush', [3, 7], [4, 7], [11, 7], [12, 7]),
  sweat: at('drop', [14, 1], [14, 2], [13, 2]),
  items: {
    partyHat: { front: PARTY_HAT },
    glasses: glassesAt(0)
  },
  kit: {
    celebrate: 'partyHat',
    read: 'glasses',
    sleep: null,
    idle: ['partyHat'],
    brief: {}
  }
})

/**
 * Doubles a sprite's resolution with Scale2x: every pixel becomes four, and
 * stair-stepped diagonals come out smoother instead of blockier. Overlapping
 * pixels are flattened first (later ones win).
 */
export const scale2x = (pixels: readonly Pixel[]): Pixel[] => {
  const grid = new Map<string, PixelRole>()
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y, role] of pixels) {
    grid.set(`${x},${y}`, role)
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  const get = (x: number, y: number): PixelRole | undefined => grid.get(`${x},${y}`)
  const out: Pixel[] = []
  const put = (x: number, y: number, role: PixelRole | undefined): void => {
    if (role) out.push([x, y, role])
  }
  for (let y = minY - 1; y <= maxY + 1; y++) {
    for (let x = minX - 1; x <= maxX + 1; x++) {
      const p = get(x, y)
      const a = get(x, y - 1)
      const b = get(x + 1, y)
      const c = get(x - 1, y)
      const d = get(x, y + 1)
      // A diagonal only fills an empty corner from the shape's outline, so
      // the background never grows into stray pixels.
      put(2 * x, 2 * y, c === a && c !== d && a !== b ? a : p)
      put(2 * x + 1, 2 * y, a === b && a !== c && b !== d ? b : p)
      put(2 * x, 2 * y + 1, d === c && d !== b && c !== a ? c : p)
      put(2 * x + 1, 2 * y + 1, b === d && b !== a && d !== c ? d : p)
    }
  }
  return out
}

export const DEFAULT_POSE: Pose = {
  eyes: 'open',
  lookX: 0,
  lookY: 0,
  mouth: 'none',
  arms: 'down',
  armPhase: 0,
  legs: 'stand',
  blush: false,
  sweat: false,
  antennaPhase: 0,
  prop: null
}

/**
 * Collapses pixels into one SVG path per role (later pixels win where two
 * overlap), so a frame renders as a handful of elements instead of ~150 rects.
 */
export const toPaths = (pixels: readonly Pixel[]): Partial<Record<PixelRole, string>> => {
  const top = new Map<string, Pixel>()
  for (const pixel of pixels) top.set(`${pixel[0]},${pixel[1]}`, pixel)
  const paths: Partial<Record<PixelRole, string>> = {}
  for (const [x, y, role] of top.values()) {
    paths[role] = (paths[role] ?? '') + `M${x} ${y}h1v1h-1z`
  }
  return paths
}

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

export const DEFAULT_BUDDY_COLOR = '#6fc2a0'

/** Swatches offered in the color pickers; any other hex color is allowed too. */
export const BUDDY_COLOR_PRESETS = [
  '#6fc2a0',
  '#f2a65a',
  '#ef6f6c',
  '#f4c95d',
  '#5dade2',
  '#8e8cf0',
  '#f28db2',
  '#8a9ba8'
] as const

const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** The color if it is a `#rrggbb` hex string, otherwise the default color. */
export const normalizeColor = (color: unknown): string =>
  typeof color === 'string' && HEX_COLOR.test(color) ? color.toLowerCase() : DEFAULT_BUDDY_COLOR

const mix = (hex: string, target: number, amount: number): string => {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return (
    '#' +
    channels
      .map((c) => Math.round(c + (target - c) * amount).toString(16).padStart(2, '0'))
      .join('')
  )
}

export const paletteFor = (color: string): Record<PixelRole, string> => {
  const body = normalizeColor(color)
  return {
    body,
    highlight: mix(body, 255, 0.45),
    shade: mix(body, 0, 0.3),
    ink: '#2a2420',
    blush: '#ff8fa3',
    tongue: '#e8566b',
    drop: '#8fd3ff',
    hat: '#ff6b8a',
    hatStripe: '#ffd166',
    frame: '#a8693f',
    lens: '#d8eefc',
    white: '#f7f4ec',
    navy: '#2e4a7d',
    gold: '#ffc93c',
    pencil: '#f4c95d',
    tan: '#e9c49a',
    red: '#e05d5d',
    leaf: '#5bb35b',
    leafDark: '#3d8a43',
    steel: '#a9b6c2',
    steelDark: '#6d7c8a',
    screen: '#8fd3ff',
    pink: '#ff8fb1',
    purple: '#9b7bea',
    cream: '#fff3d6',
    creamShade: '#e8d3a8',
    felt: '#8b5a2b',
    feltBand: '#c98a4b',
    clay: '#d9774b',
    clayDark: '#a9532e',
    inkCloud: '#3b3561',
    sac: '#ffd1e3',
    goldDark: '#d99a1e',
    purpleDark: '#6f52c4'
  }
}

// ---------------------------------------------------------------------------
// Emotes: tiny icons that pop above the buddy's head.
// ---------------------------------------------------------------------------

export type EmoteKind = 'heart' | 'exclaim' | 'question' | 'note' | 'sparkle' | 'zzz'

/** Each emote is a grid in one color, drawn above the head. */
export const EMOTES: Record<EmoteKind, { rows: string[]; color: string }> = {
  heart: { rows: ['.B.B.', 'BBBBB', 'BBBBB', '.BBB.', '..B..'], color: '#ff6b8a' },
  exclaim: { rows: ['BB', 'BB', 'BB', '..', 'BB'], color: '#ffb02e' },
  question: { rows: ['BBB.', '...B', '.BB.', '....', '.B..'], color: '#5dade2' },
  note: { rows: ['..BBB', '..B.B', '..B.B', 'BBB.B', 'BB...'], color: '#a78bfa' },
  sparkle: { rows: ['..B..', '.BBB.', 'BBBBB', '.BBB.', '..B..'], color: '#f4c95d' },
  zzz: { rows: ['BBBB', '..B.', '.B..', 'BBBB'], color: '#8a9ba8' }
}
