// A sharper take on the four new characters: the same bodies and faces
// doubled to a 32 × 28 grid with Scale2x (so outlines come out smoother, not
// blockier), with every item redrawn by hand at the finer grid so it reads at
// a glance. They show at the same on-screen size as the originals.

import {
  at,
  scale2x,
  stamp,
  type ItemArt,
  type Pixel,
  type Pose,
  type PropKind,
  type Species
} from './sprites'

interface HdParts {
  /** The original 16 × 14 character to double. */
  base: Species
  /** Rows its eyes sit below Buddy's, on the original grid. */
  eyeDy: number
  /** Items redrawn at the finer grid; any other item is doubled from the original. */
  items: Partial<Record<PropKind, ItemArt>>
  /** Fine detail on the body, drawn over the doubled body but under the face. */
  decor?: (scaled: Pixel[], pose: Pose) => Pixel[]
}

/** A one-pixel glint in each open eye, which the finer grid has room for. */
const eyeShine = (pose: Pose, eyeDy: number): Pixel[] => {
  if (pose.eyes === 'open') {
    const x = 9 + 2 * pose.lookX
    const y = 11 + 2 * pose.lookY + 2 * eyeDy
    return at('white', [x, y], [x + 12, y])
  }
  if (pose.eyes === 'wide') return at('white', [9, 9 + 2 * eyeDy], [21, 9 + 2 * eyeDy])
  return []
}

const makeHd = (parts: HdParts): Species => ({
  id: parts.base.id,
  width: 32,
  height: 28,
  kit: parts.base.kit,
  compose: (pose: Pose): Pixel[] => {
    const item = pose.prop ? parts.items[pose.prop] : undefined
    const scaled = scale2x(parts.base.compose(item ? { ...pose, prop: null } : pose))
    const body = parts.decor ? parts.decor(scaled, pose) : scaled
    return [
      ...(item?.behind ?? []),
      ...body,
      ...eyeShine(pose, parts.eyeDy),
      ...(item?.front ?? [])
    ]
  }
})

// ---------------------------------------------------------------------------
// Inky
// ---------------------------------------------------------------------------

const INKY_HD_ITEMS: Partial<Record<PropKind, ItemArt>> = {
  captainHat: {
    front: stamp(
      [
        '...WWWWWWWWWWWW...',
        '..WWWWWWWWWWWWWW..',
        '.WWWWWWWGGWWWWWWW.',
        '.WWWWWWGgGGWWWWWW.',
        '.WWWWWWWGGWWWWWWW.',
        '.EEEEEEEEEEEEEEEE.',
        'NNNNNNNNNNNNNNNNNN',
        '.NNNNNNNNNNNNNNNN.'
      ],
      7,
      -5
    )
  },
  mug: {
    front: stamp(
      [
        '...W..W...',
        '..W..W....',
        '...W..W...',
        'XXXXXXX...',
        'XFFFFFX...',
        'XXXXXXXXX.',
        'XWXWXXX.X.',
        'XWWWXXX.X.',
        'XXWXXXXXX.',
        'XXXXXXX...',
        '.XXXXX....'
      ],
      22,
      8
    )
  },
  pencils: {
    front: [
      ...stamp(['.E.', '.T.', 'TTT', 'YYY', 'YgY', 'YYY', 'YgY', 'YYY', 'YgY', 'YYY', 'MMM', 'PPP', 'PPP'], 0, 6),
      ...stamp(['.E.', '.T.', 'TTT', 'YYY', 'YgY', 'YYY', 'YgY', 'YYY', 'YgY', 'YYY', 'MMM', 'PPP', 'PPP'], 29, 6)
    ]
  },
  inkSquirt: {
    behind: stamp(
      [
        '..II.......',
        '.IIII......',
        'IIIIII..I..',
        'IIIIIII....',
        'IIIIIIII...',
        '.IIIIIIII..',
        'IIIIIIIII..',
        'IIIIIIII...',
        '.IIIIII....',
        '..III......'
      ],
      0,
      17
    ),
    front: at('inkCloud', [1, 8], [2, 8], [1, 9], [3, 12], [4, 12], [0, 14], [5, 15])
  }
}

// ---------------------------------------------------------------------------
// Pip
// ---------------------------------------------------------------------------

const PIP_HD_ITEMS: Partial<Record<PropKind, ItemArt>> = {
  lilyUmbrella: {
    front: [
      ...stamp(
        [
          '.........LLLLLL.LLLLLL.....',
          '.....LLLLLLLLLL.LLLLLLLLL..',
          '...LLLLlLLLLLLLLLLLLLlLLLLL',
          '..LLLLLLlLLLLLLLLLLlLLLLLLL',
          '.LLLLLLLLlLLLLLLLlLLLLLLLLL',
          'LLLLLLLLLLllllllllLLLLLLLLL',
          'lllllllllllllllllllllllllll'
        ],
        3,
        -7
      ),
      ...at(
        'leafDark',
        [28, 0], [28, 1], [28, 2], [28, 3], [28, 4], [28, 5], [28, 6], [28, 7],
        [28, 8], [28, 9], [28, 10], [28, 11], [28, 12], [28, 13]
      )
    ]
  },
  crown: {
    front: stamp(
      [
        'G....GG....G',
        'GG..GGGG..GG',
        'GGGGGGGGGGGG',
        'GGXGGUUGGXGG',
        'GGGGGGGGGGGG',
        'gggggggggggg'
      ],
      10,
      -4
    )
  },
  fly: {
    front: [
      ...at(
        'tongue',
        [20, 12], [21, 12], [22, 12], [23, 12], [24, 12], [25, 12], [26, 12],
        [20, 13], [21, 13], [22, 13], [23, 13], [24, 13], [25, 13], [26, 12], [27, 11]
      ),
      ...stamp(['DD..DD', 'DDWDDW', '.EEEE.', 'XEEEEX', '.EEEE.'], 25, 6)
    ]
  },
  croak: {
    front: stamp(
      [
        '....PPPPPPPP....',
        '..PPVVVVVVVVPP..',
        '.PVVWWVVVVVVVVP.',
        'PVVWWVVVVVVVVVVP',
        'PVVVVVVVVVVVVVVP',
        'PVVVVVVVVVVVVVVP',
        '.PVVVVVVVVVVVVP.',
        '..PPVVVVVVVVPP..',
        '....PPPPPPPP....'
      ],
      8,
      13
    )
  }
}

// ---------------------------------------------------------------------------
// Mochi
// ---------------------------------------------------------------------------

const MOCHI_HD_ITEMS: Partial<Record<PropKind, ItemArt>> = {
  yarn: {
    front: [
      ...stamp(
        [
          '...UUUU...',
          '.UUUUuUUU.',
          '.UUUuUUuU.',
          'UUUuUUuUUU',
          'UUuUUuUUuU',
          'UuUUuUUuUU',
          'UUUuUUuUUU',
          '.UuUUuUUU.',
          '.UUUUUUUU.',
          '...UUUU...'
        ],
        22,
        16
      ),
      ...at('purpleDark', [21, 25], [20, 26], [19, 26], [18, 27], [17, 27], [16, 27])
    ]
  },
  laptop: {
    front: stamp(
      [
        '..mmmmmmmmmmmmmmmm..',
        '..mMMMMMMMMMMMMMMm..',
        '..mMMMMMMWMWMMMMMm..',
        '..mMMMMMWMMMWMMMMm..',
        '..mMMMMMMWWWMMMMMm..',
        '..mMMMMMWWWWWMMMMm..',
        '..mMMMMMMWWWMMMMMm..',
        '..mMMMMMMMMMMMMMMm..',
        'mmmmmmmmmmmmmmmmmmmm',
        '.mmmmmmmmmmmmmmmmmm.'
      ],
      6,
      13
    )
  },
  sunglasses: {
    front: stamp(
      [
        '..EEEEEEEEEEEEEEEEEEEEEE..',
        '...EWWEEEEEE....EWWEEEEE..',
        '...EWEEEEEEE....EWEEEEEE..',
        '...EEEEEEEEE....EEEEEEEE..',
        '....EEEEEEE......EEEEEEE..',
        '.....EEEEE........EEEEE...'
      ],
      3,
      8
    )
  },
  pillow: {
    behind: stamp(
      [
        '..AAAAAAAAAAAAAAAAAAAAAAAAAAAA..',
        '.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.',
        'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        'AaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAA',
        'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        '.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.',
        '..aaaaaaaaaaaaaaaaaaaaaaaaaaaa..'
      ],
      0,
      18
    )
  }
}

/** Thin whiskers on each cheek, below the blush. */
const MOCHI_WHISKERS: Pixel[] = at(
  'shade',
  [4, 16], [5, 16], [6, 17], [4, 19], [5, 18],
  [27, 16], [26, 16], [25, 17], [27, 19], [26, 18]
)

// ---------------------------------------------------------------------------
// Sprout
// ---------------------------------------------------------------------------

const SPROUT_HD_ITEMS: Partial<Record<PropKind, ItemArt>> = {
  cowboyHat: {
    front: stamp(
      [
        '...........FFF..FFF...........',
        '..........FFFFFFFFFF..........',
        '..........FfFFFFFFFF..........',
        '..........FfFFFFFFFF..........',
        '..........ffffGfffff..........',
        '..........ffffffffff..........',
        'FF........FFFFFFFFFF........FF',
        'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF',
        '..FFFFFFFFFFFFFFFFFFFFFFFFFF..'
      ],
      1,
      -7
    )
  },
  wateringCan: {
    front: stamp(
      [
        '...mmm............',
        '..mmMmm...........',
        '...mmmM.....mmmm..',
        '.D....MM...m....m.',
        '.......MM..m....m.',
        '..D.....MMMMMMMMm.',
        '........MMmMMMMMMM',
        '.D......MMMMMMMMMM',
        '........MMmMMMMMMM',
        '........MMMMMMMMMM',
        '.........mmmmmmmm.'
      ],
      14,
      1
    )
  },
  bloom: {
    front: stamp(
      [
        '.....PP.....',
        '..PP.PP.PP..',
        '.PPPPPPPPPP.',
        '..PPPGGPPP..',
        '.PPPGGGGPPP.',
        '.PPPGGGGPPP.',
        '..PPPGGPPP..',
        '.PPPPPPPPPP.',
        '..PP.ll.PP..',
        'LLL..ll..LLL'
      ],
      10,
      -8
    )
  }
}

/** One-pixel spines in place of the doubled two-by-two ones. */
const SPROUT_SPINES: Pixel[] = at('white', [13, 3], [19, 3], [15, 13], [7, 15], [24, 15], [10, 9], [21, 9])

// ---------------------------------------------------------------------------

/** The sharper versions, keyed by the original character id. */
export const makeHdSpecies = (bases: Record<'inky' | 'pip' | 'mochi' | 'sprout', Species>) => ({
  inky: makeHd({ base: bases.inky, eyeDy: 0, items: INKY_HD_ITEMS }),
  pip: makeHd({ base: bases.pip, eyeDy: -3, items: PIP_HD_ITEMS }),
  mochi: makeHd({
    base: bases.mochi,
    eyeDy: 0,
    items: MOCHI_HD_ITEMS,
    decor: (scaled) => [...scaled, ...MOCHI_WHISKERS]
  }),
  sprout: makeHd({
    base: bases.sprout,
    eyeDy: -1,
    items: SPROUT_HD_ITEMS,
    // The doubled spines are blobs: paint them over in body green, then add fine ones.
    decor: (scaled) => [
      ...scaled.map(([x, y, role]) => [x, y, role === 'white' ? 'body' : role] as const),
      ...SPROUT_SPINES
    ]
  })
})
