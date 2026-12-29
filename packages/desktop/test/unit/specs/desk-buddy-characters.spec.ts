import { describe, expect, it } from 'vitest'
import { BuddyBrain, type Bounds } from '@/components/deskBuddy/brain'
import {
  CHARACTER_IDS,
  CHARACTERS,
  DEFAULT_CHARACTER,
  characterFor,
  speciesFor,
  switchCharacter
} from '@/components/deskBuddy/characters'
import {
  BUDDY,
  DEFAULT_POSE,
  headroom,
  kitItem,
  paletteFor,
  scale2x,
  toPaths,
  type ArmKind,
  type EyeKind,
  type LegKind,
  type MouthKind,
  type Pose
} from '@/components/deskBuddy/sprites'

const size = { width: 64, height: 56 }
const bounds: Bounds = { left: 0, top: 30, right: 1200, bottom: 800 }

const EYES: EyeKind[] = ['open', 'blink', 'happy', 'squint', 'wide', 'dizzy', 'lidded']
const MOUTHS: MouthKind[] = ['none', 'smile', 'laugh', 'o', 'flat', 'wobble']
const ARMS: ArmKind[] = ['down', 'up', 'wave', 'out', 'point', 'shrug']
const LEGS: LegKind[] = ['stand', 'stepLeft', 'stepRight', 'dangle', 'tuck']

const pick = <T>(list: readonly T[], i: number): T => list[i % list.length] as T

/** A spread of poses that between them use every eye, mouth, arm and leg. */
const poses = (): Pose[] => {
  const all: Pose[] = []
  for (let i = 0; i < 12; i++) {
    all.push({
      ...DEFAULT_POSE,
      eyes: pick(EYES, i),
      mouth: pick(MOUTHS, i),
      arms: pick(ARMS, i),
      legs: pick(LEGS, i),
      armPhase: (i % 2) as 0 | 1,
      antennaPhase: ((i >> 1) % 2) as 0 | 1,
      lookX: pick([-1, 0, 1] as const, i),
      lookY: i % 4 === 0 ? -1 : 0,
      blush: i % 2 === 0,
      sweat: i % 3 === 0
    })
  }
  return all
}

const key = (pixels: ReadonlyArray<readonly [number, number, string]>): string =>
  JSON.stringify(toPaths(pixels as never))

/** A brain with deterministic randomness and an advanceable clock. */
const setup = (kit = BUDDY.kit) => {
  let now = 1000
  let seed = 7
  const random = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  const brain = new BuddyBrain({ size, bounds, start: { x: 600, y: 400 }, random, kit })
  brain.tick(now)
  const advance = (ms: number, step = 50): void => {
    for (let elapsed = 0; elapsed < ms; elapsed += step) {
      now += step
      brain.tick(now)
    }
  }
  return { brain, advance, now: () => now }
}

describe('desk buddy characters', () => {
  it('offers the original Buddy plus Inky, Pip, Mochi and Sprout', () => {
    expect(CHARACTER_IDS).toEqual(['buddy', 'inky', 'pip', 'mochi', 'sprout'])
    expect(DEFAULT_CHARACTER).toBe('buddy')
    expect(CHARACTERS.buddy.species).toBe(BUDDY)
    expect(CHARACTERS.inky.defaultName).toBe('Inky')
  })

  it('falls back to the original Buddy for an unknown character', () => {
    expect(characterFor('robot').id).toBe('buddy')
    expect(characterFor(undefined).id).toBe('buddy')
    expect(characterFor('mochi').id).toBe('mochi')
  })

  for (const [style, pixelStyle] of [['sharper', false], ['pixel style', true]] as const) {
    for (const id of CHARACTER_IDS) {
      const character = CHARACTERS[id]
      const species = speciesFor(character, pixelStyle)

      describe(`${id} (${style})`, () => {
        it('keeps every pose inside a grid shaped like Buddy’s', () => {
        // Sharper characters use a finer grid of the same shape and on-screen size.
          expect(species.width * BUDDY.height).toBe(species.height * BUDDY.width)
          expect([16, 32]).toContain(species.width)
          for (const pose of poses()) {
            for (const [x, y] of species.compose(pose)) {
              expect(x).toBeGreaterThanOrEqual(0)
              expect(x).toBeLessThan(species.width)
              expect(y).toBeGreaterThanOrEqual(0)
              expect(y).toBeLessThan(species.height)
            }
          }
        })

        it('shows every expression, so reactions read on its face', () => {
          const faces = new Set(EYES.map((eyes) => key(species.compose({ ...DEFAULT_POSE, eyes }))))
          expect(faces.size).toBe(EYES.length)
          const mouths = new Set(MOUTHS.map((mouth) => key(species.compose({ ...DEFAULT_POSE, mouth }))))
          expect(mouths.size).toBe(MOUTHS.length)
        })

        it('draws each of its items, within the grid width and a few rows above it', () => {
          const plain = key(species.compose(DEFAULT_POSE))
          const kitItems = [
            character.species.kit.celebrate,
            character.species.kit.read,
            ...character.species.kit.idle,
            ...(character.species.kit.sleep ? [character.species.kit.sleep] : [])
          ]
          for (const item of new Set([...character.items, ...kitItems])) {
            const pixels = species.compose({ ...DEFAULT_POSE, prop: item })
            expect(key(pixels), item).not.toBe(plain)
            for (const [x, y] of pixels) {
              expect(x).toBeGreaterThanOrEqual(0)
              expect(x).toBeLessThan(species.width)
              expect(y).toBeGreaterThanOrEqual((-4 * species.width) / 16)
              expect(y).toBeLessThan(species.height)
            }
          }
        })

        it('has several items of its own that pop up now and then', () => {
          expect(character.items.length).toBeGreaterThanOrEqual(2)
          expect(species.kit.idle.length).toBeGreaterThanOrEqual(1)
        })

        it('paints only colors the palette knows', () => {
          const palette = paletteFor(character.defaultColor)
          for (const item of [null, ...character.items]) {
            for (const [, , role] of species.compose({ ...DEFAULT_POSE, prop: item })) {
              expect(palette[role], role).toMatch(/^#[0-9a-f]{6}$/)
            }
          }
        })
      })
    }
  }

  it('gives the new characters their own items, unlike each other', () => {
    expect(CHARACTERS.inky.items).toEqual(expect.arrayContaining(['captainHat', 'mug', 'pencils', 'inkSquirt']))
    expect(CHARACTERS.pip.items).toEqual(expect.arrayContaining(['lilyUmbrella', 'crown', 'fly', 'croak']))
    expect(CHARACTERS.mochi.items).toEqual(expect.arrayContaining(['yarn', 'laptop', 'sunglasses', 'pillow']))
    expect(CHARACTERS.sprout.items).toEqual(expect.arrayContaining(['cowboyHat', 'wateringCan', 'bloom']))
  })

  it('swaps the generic party hat and glasses for each character’s own items', () => {
    expect(kitItem(CHARACTERS.buddy.species.kit, 'partyHat')).toBe('partyHat')
    expect(kitItem(CHARACTERS.inky.species.kit, 'partyHat')).toBe('inkSquirt')
    expect(kitItem(CHARACTERS.pip.species.kit, 'partyHat')).toBe('croak')
    expect(kitItem(CHARACTERS.sprout.species.kit, 'partyHat')).toBe('bloom')
    expect(kitItem(CHARACTERS.mochi.species.kit, 'glasses')).toBe('glasses')
    expect(kitItem(CHARACTERS.mochi.species.kit, 'yarn')).toBe('yarn')
  })

  it('measures how far a hat pokes up above the grid', () => {
    expect(headroom(BUDDY.compose(DEFAULT_POSE))).toBe(0)
    expect(headroom(BUDDY.compose({ ...DEFAULT_POSE, prop: 'partyHat' }))).toBe(4)
    expect(headroom(CHARACTERS.sprout.species.compose({ ...DEFAULT_POSE, prop: 'cowboyHat' }))).toBe(7)
  })

  it('draws the four new characters at twice Buddy’s resolution', () => {
    for (const id of ['inky', 'pip', 'mochi', 'sprout'] as const) {
      expect([CHARACTERS[id].species.width, CHARACTERS[id].species.height]).toEqual([32, 28])
    }
  })

  it('draws them in Buddy’s chunkier pixels when pixel style is on', () => {
    for (const id of ['inky', 'pip', 'mochi', 'sprout'] as const) {
      const pixel = speciesFor(CHARACTERS[id], true)
      expect([pixel.width, pixel.height]).toEqual([BUDDY.width, BUDDY.height])
      expect(pixel.id).toBe(id)
      // Same items and reactions in either style.
      expect(pixel.kit).toBe(CHARACTERS[id].species.kit)
      expect(speciesFor(CHARACTERS[id], false)).toBe(CHARACTERS[id].species)
    }
    expect(headroom(speciesFor(CHARACTERS.sprout, true).compose({ ...DEFAULT_POSE, prop: 'cowboyHat' }))).toBe(3)
  })

  it('keeps the original Buddy the same in both styles', () => {
    expect(speciesFor(CHARACTERS.buddy, true)).toBe(BUDDY)
    expect(speciesFor(CHARACTERS.buddy, false)).toBe(BUDDY)
  })

  it('treats anything but a saved true as the sharper style', () => {
    expect(speciesFor(CHARACTERS.pip, undefined)).toBe(CHARACTERS.pip.species)
    expect(speciesFor(CHARACTERS.pip, 'true')).toBe(CHARACTERS.pip.species)
  })
})

describe('switching characters', () => {
  it('lets an unchanged name and color follow the new character', () => {
    expect(switchCharacter({ character: 'buddy', name: 'Buddy', color: '#6fc2a0' }, 'inky')).toEqual({
      deskBuddyCharacter: 'inky',
      deskBuddyName: 'Inky',
      deskBuddyColor: CHARACTERS.inky.defaultColor
    })
  })

  it('keeps a name and color the user picked', () => {
    expect(switchCharacter({ character: 'buddy', name: 'Pixel', color: '#f28db2' }, 'pip')).toEqual({
      deskBuddyCharacter: 'pip'
    })
    expect(switchCharacter({ character: 'inky', name: 'Inky', color: '#f28db2' }, 'mochi')).toEqual({
      deskBuddyCharacter: 'mochi',
      deskBuddyName: 'Mochi'
    })
  })

  it('changes nothing else when picking the current character again', () => {
    expect(switchCharacter({ character: 'sprout', name: 'Sprout', color: '#5fae6e' }, 'sprout')).toEqual({
      deskBuddyCharacter: 'sprout'
    })
  })

  it('treats an unknown saved character as the original Buddy', () => {
    expect(switchCharacter({ character: 'robot', name: 'Buddy', color: '#6fc2a0' }, 'pip')).toMatchObject({
      deskBuddyName: 'Pip'
    })
  })
})

describe('desk buddy items in the brain', () => {
  it('wears the character’s own celebration item when a list is done', () => {
    const { brain, now } = setup(CHARACTERS.sprout.species.kit)
    brain.perform([{ do: 'wear', prop: 'partyHat', ms: 20_000 }], now())
    expect(brain.view(now()).pose.prop).toBe('bloom')
  })

  it('keeps a quick effect like the ink squirt short', () => {
    const { brain, advance, now } = setup(CHARACTERS.inky.species.kit)
    brain.perform([{ do: 'wear', prop: 'partyHat', ms: 20_000 }], now())
    expect(brain.view(now()).pose.prop).toBe('inkSquirt')
    advance(3200)
    expect(brain.view(now()).pose.prop).toBeNull()
  })

  it('pops on its own items now and then when left alone', () => {
    const { brain, advance, now } = setup(CHARACTERS.pip.species.kit)
    const seen = new Set<string>()
    for (let i = 0; i < 600; i++) {
      // Keep it awake: someone is around, just not typing.
      brain.pointerMove(50, 50, now())
      advance(500)
      const prop = brain.view(now()).pose.prop
      if (prop) seen.add(prop)
    }
    expect(seen.size).toBeGreaterThan(0)
    for (const prop of seen) expect(CHARACTERS.pip.species.kit.idle).toContain(prop)
  })

  it('naps on a pillow if it has one', () => {
    const { brain, advance, now } = setup(CHARACTERS.mochi.species.kit)
    advance(90_000)
    expect(brain.activity).toBe('sleep')
    expect(brain.view(now()).pose.prop).toBe('pillow')
  })

  it('takes off what it wears when it becomes another character', () => {
    const { brain, now } = setup()
    brain.perform([{ do: 'wear', prop: 'partyHat', ms: 20_000 }], now())
    brain.setKit(CHARACTERS.mochi.species.kit)
    expect(brain.view(now()).pose.prop).toBeNull()
  })
})

describe('scale2x', () => {
  it('doubles each pixel and leaves a lone pixel square', () => {
    expect(scale2x([[0, 0, 'body']])).toEqual([
      [0, 0, 'body'],
      [1, 0, 'body'],
      [0, 1, 'body'],
      [1, 1, 'body']
    ])
  })

  it('smooths a stair-stepped diagonal instead of doubling the steps', () => {
    const steps = scale2x([
      [0, 0, 'body'],
      [1, 1, 'body']
    ])
    const keys = new Set(steps.map(([x, y]) => `${x},${y}`))
    // The empty corners between the two steps get filled in.
    expect(keys.has('2,1')).toBe(true)
    expect(keys.has('1,2')).toBe(true)
    expect(keys.has('3,0')).toBe(false)
  })
})
