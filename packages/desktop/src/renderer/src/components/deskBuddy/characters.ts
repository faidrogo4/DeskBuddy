// The characters the desk buddy can be. Each is drawn on the same 16 × 14
// grid as the original Buddy and reuses its eyes and mouths, so every
// expression, gesture and reaction works for all of them; what differs is the
// body, the limbs and the items each one pops on now and then.

import { DEFAULT_BUDDY_NAME } from 'common/deskBuddy'
import {
  BUDDY,
  DEFAULT_BUDDY_COLOR,
  at,
  buddyArms,
  buddyLegs,
  glassesAt,
  makeSpecies,
  stamp,
  type ArmKind,
  type LegKind,
  type Pixel,
  type PropKind,
  type Species
} from './sprites'
import { makeHdSpecies } from './charactersHd'

// ---------------------------------------------------------------------------
// Inky the octopus: a round dome with a frilly skirt and six tentacles.
// ---------------------------------------------------------------------------

const INKY_BODY = [
  '.....BBBBBB.....',
  '...BBBBBBSBBB...',
  '..BHHBBBBBBSBB..',
  '..BHBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '.SSSSSSSSSSSSSS.'
]

const INKY_TENTACLES: Record<LegKind, string[]> = {
  stand: ['.BB.BB.BB.BB.BB.', 'B..B...BB...B..B', '.S..S.S..S.S..S.'],
  stepLeft: ['.BB.BB.BB.BB.BB.', '.B..B..BB..B..B.', 'S..S..S..S..S..S'],
  stepRight: ['.BB.BB.BB.BB.BB.', '..B..B.BB.B..B..', '..S..S.SS.S..S..'],
  dangle: ['..B.B.B..B.B.B..', '..B.B.B..B.B.B..', '..S.S.S..S.S.S..'],
  tuck: ['.BBSBBSBBSBBSBB.']
}

const inkyLegs = (kind: LegKind): Pixel[] => stamp(INKY_TENTACLES[kind], 0, 11)

const INKY = makeSpecies({
  id: 'inky',
  body: () => stamp(INKY_BODY, 0, 1),
  legs: inkyLegs,
  arms: buddyArms,
  eyeDy: 0,
  mouthDy: 0,
  blush: at('blush', [3, 7], [4, 7], [11, 7], [12, 7]),
  sweat: at('drop', [14, 2], [14, 3], [13, 3]),
  items: {
    glasses: glassesAt(0),
    captainHat: {
      front: stamp(['.....WWWWWW.....', '....WWWGGWWW....', '....EEEEEEEE....', '...NNNNNNNNNN...'], 0, -2)
    },
    // A mug of coffee in the front tentacle, still steaming.
    mug: { front: stamp(['..W..', '.W...', 'XFFX.', 'XXXXX', 'XWXXX', 'XXXX.'], 11, 4) },
    // A pencil in each side tentacle, points up.
    pencils: {
      front: [
        ...stamp(['E', 'T', 'Y', 'Y', 'Y', 'P'], 0, 5),
        ...stamp(['E', 'T', 'Y', 'Y', 'Y', 'P'], 15, 5)
      ]
    },
    // A puff of ink out the back when a list is done.
    inkSquirt: {
      behind: stamp(['.I...', 'III..', 'IIII.', 'IIIII', 'IIII.', '.II..'], 0, 8),
      front: at('inkCloud', [1, 6], [0, 4], [3, 7])
    }
  },
  kit: {
    celebrate: 'inkSquirt',
    read: 'glasses',
    sleep: null,
    idle: ['captainHat', 'mug', 'pencils'],
    brief: { inkSquirt: 3000 }
  }
})

// ---------------------------------------------------------------------------
// Pip the frog: squat and wide, eyes up on two bumps, big flat feet.
// ---------------------------------------------------------------------------

const PIP_BODY = [
  '...BBBB..BBBB...',
  '..BHHBBBBBBBBB..',
  '..BHBBBBBBBBBB..',
  '.BBBBBBBBBBBBBB.',
  '.BBBBBBBBBBBBBB.',
  '.BBBBBBBBBBBBBB.',
  '.BBBBBBBBBBBBBB.',
  '.BBBBBBBBBBBBBB.',
  '..BBBHHHHHHBBB..',
  '...SSSSSSSSSS...'
]

const PIP_FEET: Record<LegKind, string[]> = {
  stand: ['.SSS........SSS.', '.S.S........S.S.'],
  stepLeft: ['.SSS........SS..', '............S...'],
  stepRight: ['..SS........SSS.', '...S............'],
  dangle: ['...S........S...', '...S........S...', '..SS........SS..'],
  tuck: ['.SSSS......SSSS.']
}

/** Buddy's arms in the darker shade, so they read against the frog's wide body. */
const pipArms = (kind: ArmKind, phase: 0 | 1): Pixel[] =>
  buddyArms(kind, phase).map(([x, y]) => [x, y, 'shade'] as const)

const PIP = makeSpecies({
  id: 'pip',
  body: () => stamp(PIP_BODY, 0, 1),
  legs: (kind) => stamp(PIP_FEET[kind], 0, 11),
  arms: pipArms,
  eyeDy: -3,
  mouthDy: -2,
  blush: at('blush', [2, 4], [3, 4], [12, 4], [13, 4]),
  sweat: at('drop', [14, 0], [14, 1], [13, 1]),
  items: {
    glasses: glassesAt(-3),
    // A lily pad held up as an umbrella.
    lilyUmbrella: {
      front: [
        ...stamp(['.....LLL.LLLL...', '...LLLLLLLLLLLL.', '...llllllllllll.'], 0, -3),
        ...at('leafDark', [14, 0], [14, 1], [14, 2], [14, 3], [14, 4], [14, 5], [14, 6])
      ]
    },
    crown: { front: stamp(['.....G.GG.G.....', '.....GGGGGG.....', '.....GXGGXG.....'], 0, -2) },
    // Tongue out, fly caught.
    fly: { front: [...at('tongue', [10, 6], [11, 6], [12, 6], [13, 6]), ...stamp(['DD', 'EE'], 14, 4)] },
    // The throat puffs up into a big croak when a list is done.
    croak: { front: stamp(['.VVVVVV.', 'VVVVVVVV', 'VWVVVVVV', '.VVVVVV.'], 4, 7) }
  },
  kit: {
    celebrate: 'croak',
    read: 'glasses',
    sleep: null,
    idle: ['lilyUmbrella', 'crown', 'fly'],
    brief: { croak: 2500 }
  }
})

// ---------------------------------------------------------------------------
// Mochi the cat: Buddy's round body with pointed ears, a pink nose and a tail.
// ---------------------------------------------------------------------------

const MOCHI_BODY = [
  '..B..........B..',
  '..BP........PB..',
  '..BBBBBBBBBBBB..',
  '..BHHBBBBBBBBB..',
  '..BHBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '...SSSSSSSSSS...'
]

// The tail flicks between a curl and straight up as it walks or cheers.
const MOCHI_TAIL: Record<0 | 1, Pixel[]> = {
  0: [...at('body', [1, 9], [0, 8], [0, 7], [0, 6]), ...at('shade', [1, 5])],
  1: [...at('body', [1, 9], [0, 8], [0, 7], [0, 6]), ...at('shade', [0, 5])]
}

const MOCHI = makeSpecies({
  id: 'mochi',
  body: (pose) => [
    ...MOCHI_TAIL[pose.antennaPhase],
    ...stamp(MOCHI_BODY),
    ...at('pink', [7, 7], [8, 7])
  ],
  legs: (kind) => buddyLegs(kind),
  arms: buddyArms,
  eyeDy: 0,
  mouthDy: 0,
  blush: at('blush', [3, 7], [4, 7], [11, 7], [12, 7]),
  sweat: at('drop', [15, 1], [15, 2], [14, 2]),
  items: {
    glasses: glassesAt(0),
    yarn: { front: stamp(['.UU.', 'UPUU', 'UUPU', '.UU.'], 12, 9) },
    // The back of a tiny laptop: Mochi is working.
    laptop: {
      front: stamp(['....MMMMMMMM....', '....MMMWWMMM....', '....MMMMMMMM....', '...mmmmmmmmmm...'], 0, 7)
    },
    sunglasses: {
      front: stamp(['...EEEEEEEEEE...', '...EWEE..EWEE...', '....EE....EE....'], 0, 4)
    },
    // Something soft to nap on.
    pillow: {
      behind: stamp(['.AAAAAAAAAAAAAA.', 'AAAAAAAAAAAAAAAA', 'AAAAAAAAAAAAAAAA', '.aaaaaaaaaaaaaa.'], 0, 9)
    }
  },
  kit: {
    celebrate: 'yarn',
    read: 'glasses',
    sleep: 'pillow',
    idle: ['yarn', 'laptop', 'sunglasses'],
    brief: {}
  }
})

// ---------------------------------------------------------------------------
// Sprout the cactus: a little cactus in a clay pot, with two cactus arms.
// ---------------------------------------------------------------------------

const SPROUT_BODY = [
  '......BBBB......',
  '....BBWBBWBB....',
  '...BHBBBBBBBB...',
  '...BHBBBBBBBB...',
  '...BBBBBBBBBB...',
  '...BBBBBBBBBB...',
  '...BBBBWBBBBB...',
  '...WBBBBBBBBW...',
  '...BBBBBBBBBB...',
  '...SSSSSSSSSS...',
  '..KKKKKKKKKKKK..',
  '...KKKKKKKKKK...',
  '....kkkkkkkk....'
]

const SPROUT_FEET: Record<LegKind, string[]> = {
  stand: ['....SS....SS....'],
  stepLeft: ['...SS.....SS....'],
  stepRight: ['....SS.....SS...'],
  dangle: ['.....S....S.....'],
  tuck: []
}

type Points = Array<[number, number]>
const CACTUS_LEFT_DOWN: Points = [[2, 6], [1, 6], [1, 5], [1, 4]]
const CACTUS_RIGHT_DOWN: Points = [[13, 6], [14, 6], [14, 5], [14, 4]]
const CACTUS_RIGHT_UP: Points = [[13, 5], [14, 5], [14, 4], [14, 3], [14, 2]]

const sproutArms = (kind: ArmKind, phase: 0 | 1): Pixel[] => {
  switch (kind) {
    case 'down':
      return at('body', ...CACTUS_LEFT_DOWN, ...CACTUS_RIGHT_DOWN)
    case 'up':
      return at('body', [2, 5], [1, 5], [1, 4], [1, 3], [1, 2], ...CACTUS_RIGHT_UP)
    case 'wave':
      return at(
        'body',
        ...CACTUS_LEFT_DOWN,
        ...(phase === 0 ? CACTUS_RIGHT_UP : ([[13, 5], [14, 4], [15, 3], [15, 2]] as Points))
      )
    case 'out':
      return at('body', [2, 5], [1, 5], [0, 5], [13, 5], [14, 5], [15, 5])
    case 'point':
      return at('body', ...CACTUS_LEFT_DOWN, [13, 5], [14, 5], [15, 5])
    case 'shrug':
      return at('body', [2, 6], [1, 6], [0, 5], [13, 6], [14, 6], [15, 5])
  }
}

const SPROUT = makeSpecies({
  id: 'sprout',
  body: () => stamp(SPROUT_BODY),
  legs: (kind) => stamp(SPROUT_FEET[kind], 0, 13),
  arms: sproutArms,
  eyeDy: -1,
  mouthDy: -1,
  blush: at('blush', [3, 6], [4, 6], [11, 6], [12, 6]),
  sweat: at('drop', [13, 1], [13, 2], [12, 1]),
  items: {
    glasses: glassesAt(-1),
    cowboyHat: {
      front: stamp(['......FFFF......', '.....FFFFFF.....', '.F...ffffff...F.', '.FFFFFFFFFFFFFF.'], 0, -3)
    },
    // Watering itself.
    wateringCan: {
      front: [...stamp(['M..mm.', '.MMMMm', '..MMMm', '..MMM.'], 10, 1), ...at('drop', [9, 2], [9, 0])]
    },
    // A flower opens on top when a list is done.
    bloom: { front: stamp(['.......PP.......', '......LPGPL.....', '.......PP.......'], 0, -3) }
  },
  kit: {
    celebrate: 'bloom',
    read: 'glasses',
    sleep: null,
    idle: ['cowboyHat', 'wateringCan', 'bloom'],
    brief: {}
  }
})

// ---------------------------------------------------------------------------
// The roster
// ---------------------------------------------------------------------------

export const CHARACTER_IDS = ['buddy', 'inky', 'pip', 'mochi', 'sprout'] as const
export type CharacterId = (typeof CHARACTER_IDS)[number]
export const DEFAULT_CHARACTER: CharacterId = 'buddy'

export interface Character {
  id: CharacterId
  species: Species
  /** The name it goes by until the user picks another. */
  defaultName: string
  /** Its color until the user picks another. */
  defaultColor: string
  /** Its items, for showing them off in Preferences. */
  items: readonly PropKind[]
}

/** The four new characters at Buddy's original resolution, which the sharper versions are built from. */
export const CLASSIC_SPECIES = { inky: INKY, pip: PIP, mochi: MOCHI, sprout: SPROUT }

// The four new characters show in their sharper, doubled-resolution form.
const HD = makeHdSpecies(CLASSIC_SPECIES)

export const CHARACTERS: Record<CharacterId, Character> = {
  buddy: {
    id: 'buddy',
    species: BUDDY,
    defaultName: DEFAULT_BUDDY_NAME,
    defaultColor: DEFAULT_BUDDY_COLOR,
    items: ['partyHat', 'glasses']
  },
  inky: {
    id: 'inky',
    species: HD.inky,
    defaultName: 'Inky',
    defaultColor: '#8e8cf0',
    items: ['captainHat', 'mug', 'pencils', 'inkSquirt']
  },
  pip: {
    id: 'pip',
    species: HD.pip,
    defaultName: 'Pip',
    defaultColor: '#7cc95a',
    items: ['lilyUmbrella', 'crown', 'fly', 'croak']
  },
  mochi: {
    id: 'mochi',
    species: HD.mochi,
    defaultName: 'Mochi',
    defaultColor: '#f2a65a',
    items: ['yarn', 'laptop', 'sunglasses', 'pillow']
  },
  sprout: {
    id: 'sprout',
    species: HD.sprout,
    defaultName: 'Sprout',
    defaultColor: '#5fae6e',
    items: ['cowboyHat', 'wateringCan', 'bloom']
  }
}

/**
 * The four new characters in Buddy's chunkier pixel style, the first way they
 * were drawn. "Pixel style" in the Buddy menu and Preferences switches to
 * these; Buddy itself is always drawn this way.
 */
const PIXEL_SPECIES: Partial<Record<CharacterId, Species>> = CLASSIC_SPECIES

/** How a character is drawn: its sharper look, or its pixel look when `pixelStyle` is on. */
export const speciesFor = (character: Character, pixelStyle: unknown): Species =>
  (pixelStyle === true && PIXEL_SPECIES[character.id]) || character.species

export const isCharacterId = (value: unknown): value is CharacterId =>
  typeof value === 'string' && (CHARACTER_IDS as readonly string[]).includes(value)

/** The saved character, or the original Buddy for anything unknown. */
export const characterFor = (id: unknown): Character => CHARACTERS[isCharacterId(id) ? id : DEFAULT_CHARACTER]

/**
 * The preference changes for switching to `next`. A name or color the user
 * never changed follows the character (Buddy becomes Inky, teal becomes
 * purple); one they picked themselves stays.
 */
export const switchCharacter = (
  current: { character: unknown; name: string; color: string },
  next: CharacterId
): { deskBuddyCharacter: CharacterId; deskBuddyName?: string; deskBuddyColor?: string } => {
  const from = characterFor(current.character)
  const to = CHARACTERS[next]
  const changes: { deskBuddyCharacter: CharacterId; deskBuddyName?: string; deskBuddyColor?: string } = {
    deskBuddyCharacter: next
  }
  if (from.id === to.id) return changes
  if (current.name === from.defaultName) changes.deskBuddyName = to.defaultName
  if (current.color === from.defaultColor) changes.deskBuddyColor = to.defaultColor
  return changes
}
