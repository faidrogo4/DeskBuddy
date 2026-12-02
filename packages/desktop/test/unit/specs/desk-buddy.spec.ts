import { describe, expect, it } from 'vitest'
import { BuddyBrain, type Bounds } from '@/components/deskBuddy/brain'
import { PointerTrail } from '@/components/deskBuddy/gestures'
import {
  BUDDY,
  DEFAULT_BUDDY_COLOR,
  DEFAULT_POSE,
  normalizeColor,
  paletteFor,
  toPaths,
  type Pose
} from '@/components/deskBuddy/sprites'

const size = { width: 64, height: 56 }
const bounds: Bounds = { left: 0, top: 30, right: 1200, bottom: 800 }

/** A brain at (600, 400) with deterministic randomness and an advanceable clock. */
const setup = (calm = false) => {
  let now = 1000
  // Seeded LCG: varied rolls, same every run.
  let seed = 42
  const random = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  const brain = new BuddyBrain({ size, bounds, start: { x: 600, y: 400 }, random, calm })
  brain.tick(now)
  const advance = (ms: number, step = 16): void => {
    for (let elapsed = 0; elapsed < ms; elapsed += step) {
      now += step
      brain.tick(now)
    }
  }
  /** Moves the pointer through `points`, one every `gap` ms, ticking in between. */
  const move = (points: Array<[number, number]>, gap = 16): void => {
    for (const [x, y] of points) {
      now += gap
      brain.pointerMove(x, y, now)
      brain.tick(now)
    }
  }
  return { brain, advance, move, now: () => now }
}

/** The buddy's on-screen center for the setup above. */
const center = { x: 600, y: 400 - 28 }

describe('desk buddy sprites', () => {
  const compose = (pose: Partial<Pose>) => BUDDY.compose({ ...DEFAULT_POSE, ...pose })

  it('keeps every pose inside the species grid', () => {
    const variants: Array<Partial<Pose>> = [
      {},
      { eyes: 'dizzy', mouth: 'laugh', arms: 'up', legs: 'dangle', blush: true, sweat: true },
      { eyes: 'wide', arms: 'out', legs: 'tuck', antennaPhase: 1 },
      { eyes: 'lidded', lookX: -1, mouth: 'wobble', arms: 'wave', armPhase: 1, legs: 'stepLeft' },
      { eyes: 'open', lookX: 1, lookY: -1, legs: 'stepRight' }
    ]
    for (const variant of variants) {
      for (const [x, y] of compose(variant)) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThan(BUDDY.width)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThan(BUDDY.height)
      }
    }
  })

  it('is left-right symmetric above the feet, so mirroring it for a left-facing buddy looks right', () => {
    // The highlight is a lighter patch of body on one side; the feet point forward.
    const cells = compose({})
      .filter(([, y]) => y < 11)
      .map(([x, y, role]) => [x, y, role === 'highlight' ? 'body' : role] as const)
    const keys = new Set(cells.map(([x, y, role]) => `${x},${y},${role}`))
    for (const [x, y, role] of cells) {
      expect(keys.has(`${BUDDY.width - 1 - x},${y},${role}`)).toBe(true)
    }
  })

  it('moves the eyes toward where the buddy looks', () => {
    const inkXs = (pose: Partial<Pose>) =>
      compose(pose).filter(([, , role]) => role === 'ink').map(([x]) => x)
    const center = Math.min(...inkXs({}))
    expect(Math.min(...inkXs({ lookX: 1 }))).toBe(center + 1)
    expect(Math.min(...inkXs({ lookX: -1 }))).toBe(center - 1)
  })

  it('merges pixels into one path per color, later layers winning', () => {
    const paths = toPaths([
      [0, 0, 'body'],
      [1, 0, 'body'],
      [1, 0, 'ink']
    ])
    expect(paths.body).toBe('M0 0h1v1h-1z')
    expect(paths.ink).toBe('M1 0h1v1h-1z')
  })

  it('derives a lighter highlight and darker shade from the chosen color', () => {
    const palette = paletteFor('#808080')
    expect(palette.body).toBe('#808080')
    expect(parseInt(palette.highlight.slice(1, 3), 16)).toBeGreaterThan(0x80)
    expect(parseInt(palette.shade.slice(1, 3), 16)).toBeLessThan(0x80)
  })

  it('falls back to the default color for anything that is not #rrggbb', () => {
    expect(normalizeColor('#ABCDEF')).toBe('#abcdef')
    expect(normalizeColor('red')).toBe(DEFAULT_BUDDY_COLOR)
    expect(normalizeColor(undefined)).toBe(DEFAULT_BUDDY_COLOR)
    expect(normalizeColor('#abc')).toBe(DEFAULT_BUDDY_COLOR)
  })
})

describe('pointer trail', () => {
  it('counts back-and-forth scrubs but not a one-way stroke', () => {
    const scrub = new PointerTrail()
    const xs = [0, 15, 30, 15, 0, 15, 30, 15, 0]
    xs.forEach((x, i) => scrub.add(x, 0, i * 20))
    expect(scrub.reversals(160, 700)).toBe(3)

    const stroke = new PointerTrail()
    for (let i = 0; i < 10; i++) stroke.add(i * 10, 0, i * 20)
    expect(stroke.reversals(180, 700)).toBe(0)
  })

  it('ignores jitter smaller than the travel threshold', () => {
    const trail = new PointerTrail()
    ;[0, 2, 0, 2, 0, 2, 0].forEach((x, i) => trail.add(x, 0, i * 16))
    expect(trail.reversals(96, 700)).toBe(0)
  })

  it('measures velocity over the recent span only', () => {
    const trail = new PointerTrail()
    trail.add(0, 0, 0)
    trail.add(0, 0, 500)
    trail.add(50, 0, 550)
    expect(trail.velocity(550, 90).vx).toBeCloseTo(1)
  })
})

describe('desk buddy brain', () => {
  /** Scrubs across the buddy `swings` times at about eight direction changes a second. */
  const scrub = (move: (points: Array<[number, number]>, gap?: number) => void, swings: number): void => {
    for (let i = 0; i < swings; i++) {
      const to = i % 2 === 0 ? center.x + 22 : center.x - 22
      const from = i % 2 === 0 ? center.x - 22 : center.x + 22
      const points: Array<[number, number]> = []
      for (let step = 1; step <= 3; step++) points.push([from + ((to - from) * step) / 3, center.y])
      move(points, 30)
    }
  }

  it('giggles, then laughs, when tickled back and forth', () => {
    const { brain, move, now } = setup()
    move([[center.x - 22, center.y]], 200)
    scrub(move, 5)
    expect(brain.reaction).toBe('giggle')
    expect(brain.view(now()).speech?.kind).toBe('giggle')
    scrub(move, 12)
    expect(brain.reaction).toBe('laugh')
  })

  it('begs for mercy when tickled too long, then scoots away', () => {
    const { brain, move, advance } = setup()
    move([[center.x - 22, center.y]], 200)
    scrub(move, 40)
    expect(brain.reaction).toBe('mercy')
    const before = brain.x
    advance(2500)
    expect(brain.reaction).not.toBe('mercy')
    expect(Math.abs(brain.x - before)).toBeGreaterThan(20)
  })

  it('takes a slow back-and-forth stroke as petting, not tickling', () => {
    const { brain, move, now } = setup()
    const stroke: Array<[number, number]> = []
    for (let pass = 0; pass < 3; pass++) {
      for (let x = center.x - 28; x <= center.x + 28; x += 4) stroke.push([x, center.y - 20])
      for (let x = center.x + 28; x >= center.x - 28; x -= 4) stroke.push([x, center.y - 20])
    }
    move(stroke, 30)
    expect(brain.reaction).toBe('petted')
    expect(brain.view(now()).emote).toBe('heart')
  })

  it('gets shoved by a fast swipe into it', () => {
    const { brain, move } = setup()
    const swipe: Array<[number, number]> = []
    for (let x = center.x - 200; x <= center.x; x += 25) swipe.push([x, center.y])
    move(swipe, 16)
    expect(brain.reaction).toBe('pushed')
    expect(brain.vx).toBeGreaterThan(0)
  })

  it('just looks when the pointer arrives slowly', () => {
    const { brain, move } = setup()
    const approach: Array<[number, number]> = []
    for (let x = center.x - 60; x <= center.x; x += 3) approach.push([x, center.y])
    move(approach, 16)
    expect(brain.reaction).toBe('curious')
    expect(brain.vx).toBe(0)
  })

  it('hops on a click and gets annoyed by repeated clicks', () => {
    const { brain, advance, now } = setup()
    brain.pointerDown(center.x, center.y, now())
    brain.pointerUp(now())
    expect(brain.reaction).toBe('boop')
    advance(48)
    expect(brain.z).toBeGreaterThan(0)
    for (let i = 0; i < 2; i++) {
      advance(100)
      brain.pointerDown(center.x, center.y, now())
      brain.pointerUp(now())
    }
    expect(brain.reaction).toBe('annoyed')
  })

  it('can be picked up, carried and dropped where it then stays', () => {
    let home = { x: 0, y: 0 }
    let now = 1000
    const brain = new BuddyBrain({
      size,
      bounds,
      start: { x: 600, y: 400 },
      random: () => 0.1,
      onHomeChange: (point) => (home = point)
    })
    brain.tick(now)
    brain.pointerDown(center.x, center.y, now)
    for (let i = 1; i <= 20; i++) {
      now += 50
      brain.pointerDrag(center.x - i * 10, center.y + i * 5, now)
      brain.tick(now)
    }
    expect(brain.activity).toBe('held')
    expect(brain.view(now).pose.legs).toBe('dangle')
    now += 200
    brain.pointerDrag(center.x - 200, center.y + 100, now)
    brain.pointerUp(now)
    for (let i = 0; i < 200; i++) brain.tick((now += 16))
    expect(brain.activity).toBe('idle')
    expect(brain.x).toBeCloseTo(400, 0)
    expect(home.x).toBeCloseTo(brain.x)
    // A dropped buddy stays near where it was put, even though `random`
    // (0.1) would otherwise pick a walk right away.
    for (let i = 0; i < 600; i++) brain.tick((now += 16))
    expect(Math.hypot(brain.x - home.x, brain.y - home.y)).toBeLessThan(1)
  })

  it('treats a press without movement as a click, not a drag', () => {
    const { brain, now } = setup()
    brain.pointerDown(center.x, center.y, now())
    brain.pointerDrag(center.x + 2, center.y + 1, now() + 10)
    brain.pointerUp(now() + 20)
    expect(brain.activity).not.toBe('held')
    expect(brain.reaction).toBe('boop')
  })

  it('stays inside the bounds when thrown hard at a wall', () => {
    const { brain } = setup()
    let now = 5000
    brain.pointerDown(center.x, center.y, now)
    for (let i = 1; i <= 6; i++) {
      now += 16
      brain.pointerDrag(center.x + i * 40, center.y, now)
    }
    brain.pointerUp(now)
    for (let i = 0; i < 300; i++) brain.tick((now += 16))
    expect(brain.x).toBeLessThanOrEqual(bounds.right - size.width / 2)
    expect(brain.x).toBeGreaterThanOrEqual(bounds.left + size.width / 2)
  })

  it('wanders when left alone but not while the user types', () => {
    const { brain, advance, now } = setup()
    brain.keyActivity(now())
    advance(5000)
    expect(brain.activity).not.toBe('walk')
    advance(6000)
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) {
      advance(500)
      seen.add(brain.activity)
    }
    expect(seen.has('walk')).toBe(true)
  })

  it('never wanders off in reduced-motion mode', () => {
    const { brain, advance } = setup(true)
    const start = { x: brain.x, y: brain.y }
    advance(60_000, 50)
    expect(brain.x).toBe(start.x)
    expect(brain.y).toBe(start.y)
  })

  it('falls asleep when the user is away and wakes when approached', () => {
    const { brain, advance, move, now } = setup()
    advance(90_000, 50)
    expect(brain.activity).toBe('sleep')
    expect(brain.view(now()).emote).toBe('zzz')
    move([[brain.x, brain.y - 28]], 16)
    expect(brain.activity).toBe('idle')
    expect(brain.reaction).toBe('yawn')
  })

  it('keeps the buddy inside new bounds after the window shrinks', () => {
    const { brain } = setup()
    brain.setBounds({ left: 0, top: 30, right: 300, bottom: 200 })
    expect(brain.x).toBeLessThanOrEqual(300 - size.width / 2)
    expect(brain.y).toBeLessThanOrEqual(200)
    expect(brain.home.x).toBeLessThanOrEqual(300 - size.width / 2)
  })

  it('reports settled only while nothing moves or reacts', () => {
    const { brain, advance, now } = setup(true)
    advance(100)
    expect(brain.settled).toBe(true)
    brain.pointerDown(center.x, center.y, now())
    expect(brain.settled).toBe(false)
    brain.pointerUp(now())
    expect(brain.settled).toBe(false)
    advance(2000)
    expect(brain.settled).toBe(true)
  })

  it('queues sounds for the view to play, once each', () => {
    const { brain, now } = setup()
    brain.pointerDown(center.x, center.y, now())
    brain.pointerUp(now())
    expect(brain.drainSounds()).toEqual(['boop'])
    expect(brain.drainSounds()).toEqual([])
  })
})
