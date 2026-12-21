import { PointerTrail } from './gestures'
import { BUDDY, DEFAULT_POSE, kitItem, type EmoteKind, type ItemKit, type Pose, type PropKind } from './sprites'

// The buddy's behavior and physics, free of the DOM so it can be driven by a
// fake clock in tests. The world is a 2.5D floor: (x, y) is where the feet
// touch the window, z is how high above that spot the buddy is (picked up,
// hopping, flying after a throw). Distances are CSS px, times are ms.

export interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Point {
  x: number
  y: number
}

export type Activity = 'idle' | 'walk' | 'sit' | 'sleep' | 'held' | 'airborne'

/** A short-lived response to the user that overrides the activity's face. */
export type Reaction =
  | 'none'
  | 'curious'
  | 'boop'
  | 'giggle'
  | 'laugh'
  | 'mercy'
  | 'petted'
  | 'pushed'
  | 'bonk'
  | 'annoyed'
  | 'dizzy'
  | 'yawn'
  | 'wave'
  | 'hop'

export type SpeechKind =
  | 'hello'
  | 'bye'
  | 'boop'
  | 'giggle'
  | 'laugh'
  | 'mercy'
  | 'phew'
  | 'petted'
  | 'pushed'
  | 'bonk'
  | 'whee'
  | 'putMeDown'
  | 'annoyed'
  | 'dizzy'
  | 'yawn'
  | 'renamed'
  | 'recolored'
  | 'switched'

export type SoundKind = 'boop' | 'giggle' | 'laugh' | 'purr' | 'whee' | 'bonk' | 'yawn' | 'huff' | 'pop'

/** A body-language move the buddy holds for a while during a performance. */
export type Gesture = 'point' | 'cheer' | 'shrug' | 'think' | 'wave'

/**
 * One step of a performance: a short scripted sequence the buddy plays out,
 * such as running over to a checklist and pointing at it. Steps run in order;
 * `face`, `say`, `wear`, `sound` and `cue` take no time. Anything the user does to the
 * buddy (pressing, shoving, tickling, typing) cuts a performance short.
 */
export type Step =
  | { do: 'goto'; to: Point }
  | { do: 'face'; toward: Point }
  | { do: 'gesture'; gesture: Gesture; ms: number; toward?: Point }
  | { do: 'say'; text: string; ms?: number }
  | { do: 'wear'; prop: PropKind | null; ms?: number }
  | { do: 'sound'; sound: SoundKind }
  | { do: 'wait'; ms: number }
  /** Calls `fn` when reached, for effects outside the buddy (like highlighting what it points at). */
  | { do: 'cue'; fn: () => void }

export interface BuddyView {
  /** Feet position in window px. */
  x: number
  y: number
  /** Height above the feet position in px. */
  z: number
  facing: 1 | -1
  pose: Pose
  /** Degrees, clockwise. */
  tilt: number
  /** Where the tilt pivots: the hand holding the buddy, or its feet. */
  tiltOrigin: 'top' | 'bottom'
  scaleX: number
  scaleY: number
  /** `seq` changes whenever a new line starts, so the view can pick a fresh wording. */
  speech: { kind: SpeechKind | null; text: string | null; seq: number } | null
  emote: EmoteKind | null
  /** 1 on the floor, shrinking as the buddy rises. */
  shadowScale: number
}

export interface BuddyBrainOptions {
  /** On-screen sprite size in px. */
  size: { width: number; height: number }
  /** The visible area the buddy lives in, in window px. */
  bounds: Bounds
  /** Initial feet position; defaults to the bottom-right of the bounds. */
  start?: Point
  random?: () => number
  /** Reduced motion: no wandering, hopping or wobbling of its own accord. */
  calm?: boolean
  /** Called whenever the spot the buddy returns to changes (after a drop or throw). */
  onHomeChange?: (home: Point) => void
  /** The character's items; defaults to the original Buddy's. */
  kit?: ItemKit
}

const WALK_SPEED = 0.045
/** Speed when a performance sends the buddy somewhere: a scamper, not a stroll. */
const RUN_SPEED = 0.32
const GRAVITY = 0.0028
/** Fraction of ground speed kept per ms while sliding. */
const FRICTION = 0.0045
const HOLD_LIFT = 10
const MAX_THROW = 2.2
const PUSH_MIN_SPEED = 0.6
/** Hover path speed (px/ms) dividing a slow stroke (petting) from a brisk scrub (tickling). */
const TICKLE_MIN_SPEED = 0.22
const WANDER_RADIUS = 220
const SLEEP_AFTER = 75_000
/** No wandering for this long after the last keystroke. */
const TYPING_QUIET = 6000
/** How long an item the buddy pops on by itself stays on, in ms. */
const IDLE_ITEM_MS = 7000
const TICKLE_LAUGH = 7
const TICKLE_MERCY = 16

export class BuddyBrain {
  x: number
  y: number
  z = 0
  vx = 0
  vy = 0
  vz = 0
  facing: 1 | -1 = -1
  activity: Activity = 'idle'
  reaction: Reaction = 'none'
  home: Point

  private readonly size: { width: number; height: number }
  private bounds: Bounds
  private readonly random: () => number
  private readonly calm: boolean
  private readonly onHomeChange?: (home: Point) => void
  private kit: ItemKit

  private lastTick = -1
  private reactionUntil = 0
  private activityUntil = 0
  private nextDecisionAt = 0
  private target: Point | null = null
  private walkDistance = 0

  private pointer: Point | null = null
  private readonly approach = new PointerTrail(250)
  private readonly hoverTrail = new PointerTrail(900)
  private readonly dragTrail = new PointerTrail(900)
  private hovering = false
  private lastLeaveAt = -Infinity
  private lastCuriousAt = -Infinity

  /** Reversals per hover; decays so a pause lets the buddy catch its breath. */
  private tickle = 0
  private countedReversals = 0
  private tickleImmuneUntil = 0
  /** px stroked slowly over the buddy; decays. */
  private pet = 0

  private clicks: number[] = []
  private press: {
    x: number
    y: number
    offsetX: number
    offsetY: number
    since: number
    dragging: boolean
    complained: boolean
  } | null = null

  private shake = 0
  private countedShakes = 0

  private tilt = 0
  private tiltVelocity = 0
  private squash = 0

  private lastInputAt = -Infinity
  private lastTypingAt = -Infinity
  private wakeAt = 0

  private blinkAt = 0
  private blinkUntil = 0
  private glanceX: -1 | 0 | 1 = 0
  private glanceUntil = 0

  private speechState: {
    kind: SpeechKind | null
    text: string | null
    seq: number
    since: number
    until: number
  } | null = null

  private steps: Step[] = []
  private stepStarted = false
  private stepDeadline = 0
  private walkSpeed = WALK_SPEED
  private gestureState: { gesture: Gesture; until: number } | null = null
  private propState: { prop: PropKind; until: number } | null = null
  private speechSeq = 0
  private emoteState: { kind: EmoteKind; until: number } | null = null
  private readonly soundQueue: SoundKind[] = []
  private readonly lastSoundAt = new Map<SoundKind, number>()

  constructor(options: BuddyBrainOptions) {
    this.size = options.size
    this.bounds = options.bounds
    this.random = options.random ?? Math.random
    this.calm = options.calm ?? false
    this.onHomeChange = options.onHomeChange
    this.kit = options.kit ?? BUDDY.kit
    const limits = this.limits()
    const start = options.start ?? { x: limits.maxX - 40, y: limits.maxY - 24 }
    this.x = clamp(start.x, limits.minX, limits.maxX)
    this.y = clamp(start.y, limits.minY, limits.maxY)
    this.home = { x: this.x, y: this.y }
  }

  // -------------------------------------------------------------------------
  // Inputs
  // -------------------------------------------------------------------------

  /** Switches to another character's items; whatever is worn now comes off. */
  setKit(kit: ItemKit): void {
    this.kit = kit
    this.propState = null
  }

  setBounds(bounds: Bounds): void {
    this.bounds = bounds
    const limits = this.limits()
    this.x = clamp(this.x, limits.minX, limits.maxX)
    this.y = clamp(this.y, limits.minY, limits.maxY)
    this.home = {
      x: clamp(this.home.x, limits.minX, limits.maxX),
      y: clamp(this.home.y, limits.minY, limits.maxY)
    }
    if (this.target) {
      this.target = {
        x: clamp(this.target.x, limits.minX, limits.maxX),
        y: clamp(this.target.y, limits.minY, limits.maxY)
      }
    }
  }

  /** Any pointer movement in the window while no button is held on the buddy. */
  pointerMove(px: number, py: number, now: number): void {
    this.noteActivity(now)
    const previous = this.pointer
    this.pointer = { x: px, y: py }
    this.approach.add(px, py, now)
    if (this.press) return

    const inside = this.hitTest(px, py)
    if (inside && !this.hovering) this.enter(now)
    else if (!inside && this.hovering) this.leave(now)

    if (this.hovering) {
      this.hoverTrail.add(px, py, now)
      const travelled = previous ? Math.hypot(px - previous.x, py - previous.y) : 0
      this.feelHover(now, travelled)
    }
  }

  pointerLeaveWindow(now: number): void {
    this.pointer = null
    if (this.hovering) this.leave(now)
  }

  /** Primary button pressed on the buddy. */
  pointerDown(px: number, py: number, now: number): void {
    this.noteActivity(now)
    this.cancelPerformance()
    this.press = {
      x: px,
      y: py,
      offsetX: this.x - px,
      offsetY: this.y - this.z - py,
      since: now,
      dragging: false,
      complained: false
    }
    this.dragTrail.clear()
    this.dragTrail.add(px, py, now)
  }

  /** Pointer movement while the button pressed on the buddy is still down. */
  pointerDrag(px: number, py: number, now: number): void {
    const press = this.press
    if (!press) return
    this.noteActivity(now)
    this.pointer = { x: px, y: py }
    this.dragTrail.add(px, py, now)

    if (!press.dragging) {
      if (Math.hypot(px - press.x, py - press.y) < 4) return
      press.dragging = true
      this.activity = 'held'
      this.target = null
      this.vx = this.vy = this.vz = 0
      this.shake = 0
      this.countedShakes = 0
      this.setReaction('none', now, 0)
      this.emote('exclaim', now, 700)
      this.sound('pop', now)
    }

    const limits = this.limits()
    this.x = clamp(px + press.offsetX, limits.minX, limits.maxX)
    this.z = HOLD_LIFT
    this.y = clamp(py + press.offsetY + HOLD_LIFT, limits.minY, limits.maxY)

    const shakes = this.dragTrail.reversals(now, 800, 14)
    if (shakes > this.countedShakes) this.shake += shakes - this.countedShakes
    this.countedShakes = shakes

    const { vx } = this.dragTrail.velocity(now, 60)
    if (Math.abs(vx) > 1 && this.shake < 4) this.say('whee', now, 1000)
    if (!press.complained && now - press.since > 5000) {
      press.complained = true
      this.say('putMeDown', now, 1800)
    }
  }

  /** The button pressed on the buddy went up: either a click or the end of a drag. */
  pointerUp(now: number): void {
    const press = this.press
    if (!press) return
    this.press = null
    if (!press.dragging) {
      this.click(now)
      return
    }
    const v = this.dragTrail.velocity(now, 80)
    const speed = Math.hypot(v.vx, v.vy)
    const scale = speed > MAX_THROW ? MAX_THROW / speed : speed < 0.15 ? 0 : 1
    this.vx = v.vx * scale
    this.vy = v.vy * scale * 0.7
    this.vz = Math.min(0.4, speed * 0.15)
    this.activity = 'airborne'
    if (speed > 0.9) {
      this.say('whee', now, 1100)
      this.sound('whee', now)
    }
  }

  keyActivity(now: number): void {
    this.lastInputAt = now
    this.lastTypingAt = now
    this.cancelPerformance()
    if (this.activity === 'walk') {
      this.activity = 'idle'
      this.target = null
      this.nextDecisionAt = now + 1500
    }
  }

  /** Greets on appearing (shown again, or at launch). */
  appear(now: number): void {
    this.setReaction('wave', now, 1600)
    this.say('hello', now, 1800)
    this.emote('sparkle', now, 900)
    this.sound('pop', now)
    this.nextDecisionAt = now + 3000
  }

  /** Waves goodbye; the view hides the buddy once this has played. */
  farewell(now: number): void {
    this.press = null
    this.cancelPerformance()
    this.activity = 'idle'
    this.target = null
    this.setReaction('wave', now, 900)
    this.say('bye', now, 900, true)
    this.sound('pop', now)
  }

  /** Reaction to being renamed, recolored or turned into another character. */
  celebrate(kind: 'renamed' | 'recolored' | 'switched', now: number): void {
    if (this.activity === 'sleep') this.activity = 'idle'
    this.setReaction('hop', now, 900)
    if (this.z === 0 && !this.calm) this.vz = 0.45
    this.say(kind, now, 2200, true)
    this.emote('sparkle', now, 900)
    this.sound('boop', now)
  }

  /**
   * Plays `steps`, replacing any performance in progress. Returns false, doing
   * nothing, while the user is holding or has just thrown the buddy.
   */
  perform(steps: Step[], now: number): boolean {
    if (this.press || this.activity === 'held' || this.activity === 'airborne') return false
    this.cancelPerformance()
    if (this.activity === 'sleep' || this.activity === 'sit') this.activity = 'idle'
    this.wakeAt = 0
    this.reaction = 'none'
    this.steps = [...steps]
    this.runSteps(now)
    return true
  }

  cancelPerformance(): void {
    if (this.steps.length && this.activity === 'walk') {
      this.activity = 'idle'
      this.target = null
    }
    this.steps = []
    this.stepStarted = false
    this.gestureState = null
    this.walkSpeed = WALK_SPEED
  }

  get performing(): boolean {
    return this.steps.length > 0
  }

  /** Whether the user typed within the last `ms`. */
  typedWithin(ms: number, now: number): boolean {
    return now - this.lastTypingAt < ms
  }

  // -------------------------------------------------------------------------
  // Simulation
  // -------------------------------------------------------------------------

  tick(now: number): void {
    if (this.lastTick < 0) {
      this.lastInputAt = Math.max(this.lastInputAt, now)
      this.nextDecisionAt = Math.max(this.nextDecisionAt, now + 2500)
    }
    const dt = this.lastTick < 0 ? 16 : clamp(now - this.lastTick, 0, 50)
    this.lastTick = now

    if (this.activity === 'held') {
      const { vx } = this.dragTrail.velocity(now, 90)
      const target = clamp(-vx * 28, -35, 35)
      this.spring(target, dt, 0.0009, 0.012)
    } else {
      this.integrate(dt, now)
      this.spring(0, dt, 0.0006, 0.01)
    }
    this.squash *= Math.exp(-dt * 0.012)
    this.tickle = Math.max(0, this.tickle - dt * 0.0025)
    this.pet = Math.max(0, this.pet - dt * 0.03)

    if (this.activity === 'walk') this.walk(dt, now)
    if (this.steps.length) this.runSteps(now)
    if (this.activity === 'sit' && now >= this.activityUntil) this.activity = 'idle'
    if (this.activity === 'sleep' && this.wakeAt && now >= this.wakeAt) this.wake(now)

    if (this.reaction !== 'none' && now >= this.reactionUntil) this.endReaction(now)

    if (
      (this.activity === 'idle' || this.activity === 'sit') &&
      this.reaction === 'none' &&
      !this.hovering &&
      !this.press &&
      !this.steps.length &&
      now >= this.nextDecisionAt
    ) {
      this.decide(now)
    }

    if (now >= this.blinkAt) {
      this.blinkUntil = now + 130
      this.blinkAt = now + 2200 + this.random() * 4000
    }
  }

  view(now: number): BuddyView {
    const pose = this.pose(now)
    let tilt = this.tilt
    if (!this.calm && this.activity !== 'held') {
      if (this.reaction === 'giggle') tilt += Math.sin(now / 35) * 5
      else if (this.reaction === 'laugh') tilt += Math.sin(now / 30) * 8
      else if (this.reaction === 'mercy') tilt += Math.sin(now / 25) * 10
      else if (this.reaction === 'dizzy') tilt += Math.sin(now / 180) * 10
      else if (this.gestureAt(now) === 'cheer') tilt += Math.sin(now / 60) * 6
    }
    const breathing = this.calm || this.activity !== 'idle' ? 0 : Math.sin(now / 650) * 0.025
    const squash = this.calm ? 0 : this.squash
    return {
      x: this.x,
      y: this.y,
      z: this.z,
      facing: this.facing,
      pose,
      tilt,
      tiltOrigin: this.activity === 'held' ? 'top' : 'bottom',
      scaleX: 1 + squash * 0.6 - breathing * 0.4,
      scaleY: 1 - squash + breathing,
      speech:
        this.speechState && now < this.speechState.until
          ? { kind: this.speechState.kind, text: this.speechState.text, seq: this.speechState.seq }
          : null,
      emote:
        this.emoteState && now < this.emoteState.until
          ? this.emoteState.kind
          : this.activity === 'sleep'
            ? 'zzz'
            : null,
      shadowScale: 1 - Math.min(0.5, this.z / 80)
    }
  }

  /** Sounds requested since the last call, oldest first. */
  drainSounds(): SoundKind[] {
    return this.soundQueue.splice(0)
  }

  hitTest(px: number, py: number): boolean {
    const halfWidth = this.size.width / 2
    const bottom = this.y - this.z
    return (
      px >= this.x - halfWidth &&
      px <= this.x + halfWidth &&
      py >= bottom - this.size.height &&
      py <= bottom
    )
  }

  /** Whether a button press on the buddy is in progress. */
  get pressed(): boolean {
    return this.press !== null
  }

  /**
   * True while nothing moves or reacts and the pointer isn't on the buddy:
   * the view then only breathes and blinks, so it can be drawn less often.
   */
  get settled(): boolean {
    return (
      (this.activity === 'idle' || this.activity === 'sit' || this.activity === 'sleep') &&
      this.reaction === 'none' &&
      !this.press &&
      !this.hovering &&
      !this.steps.length &&
      this.z === 0 &&
      this.vx === 0 &&
      this.vy === 0 &&
      this.squash < 0.01 &&
      Math.abs(this.tilt) < 0.1 &&
      Math.abs(this.tiltVelocity) < 0.001
    )
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  /** Feet positions that keep the whole sprite inside the bounds. */
  private limits(): { minX: number; maxX: number; minY: number; maxY: number } {
    const halfWidth = this.size.width / 2
    const { left, right, top, bottom } = this.bounds
    const minX = left + halfWidth
    const minY = top + this.size.height
    return {
      minX,
      maxX: Math.max(minX, right - halfWidth),
      minY,
      maxY: Math.max(minY, bottom)
    }
  }

  private noteActivity(now: number): void {
    this.lastInputAt = now
    if (this.activity === 'sleep' && !this.wakeAt) this.wakeAt = now + 2000 + this.random() * 2000
  }

  private spring(target: number, dt: number, stiffness: number, damping: number): void {
    const force = (target - this.tilt) * stiffness - this.tiltVelocity * damping
    this.tiltVelocity += force * dt
    this.tilt += this.tiltVelocity * dt
  }

  private integrate(dt: number, now: number): void {
    const limits = this.limits()
    if (this.vx !== 0 || this.vy !== 0) {
      this.x += this.vx * dt
      this.y += this.vy * dt
      const keep = Math.exp(-dt * FRICTION)
      this.vx *= keep
      this.vy *= keep
      if (Math.hypot(this.vx, this.vy) < 0.01) this.vx = this.vy = 0
    }

    let impact = 0
    if (this.x < limits.minX || this.x > limits.maxX) {
      this.x = clamp(this.x, limits.minX, limits.maxX)
      impact = Math.max(impact, Math.abs(this.vx))
      this.vx = -this.vx * 0.45
    }
    if (this.y < limits.minY || this.y > limits.maxY) {
      this.y = clamp(this.y, limits.minY, limits.maxY)
      impact = Math.max(impact, Math.abs(this.vy))
      this.vy = -this.vy * 0.45
    }
    if (impact > 0.4) {
      this.setReaction('bonk', now, 900)
      this.say('bonk', now, 1000)
      this.sound('bonk', now)
      this.squash = Math.min(0.3, impact * 0.2)
    }

    if (this.z > 0 || this.vz !== 0) {
      this.vz -= GRAVITY * dt
      this.z += this.vz * dt
      if (this.z <= 0) {
        const fall = -this.vz
        this.z = 0
        this.vz = fall > 0.35 ? fall * 0.3 : 0
        if (fall > 0.15) this.squash = Math.max(this.squash, Math.min(0.35, fall * 0.35))
      }
    }

    if (
      this.activity === 'airborne' &&
      this.z === 0 &&
      this.vz === 0 &&
      this.vx === 0 &&
      this.vy === 0
    ) {
      this.land(now)
    }
  }

  private land(now: number): void {
    this.activity = 'idle'
    this.home = { x: this.x, y: this.y }
    this.onHomeChange?.(this.home)
    // Somewhere the user chose: stay put a while before wandering off again.
    this.nextDecisionAt = now + 20_000 + this.random() * 20_000
    if (this.shake >= 4) {
      this.setReaction('dizzy', now, 1800)
      this.say('dizzy', now, 1800)
    }
    this.shake = 0
  }

  private walk(dt: number, now: number): void {
    const target = this.target
    if (!target) {
      this.activity = 'idle'
      return
    }
    const dx = target.x - this.x
    const dy = target.y - this.y
    const distance = Math.hypot(dx, dy)
    const step = this.walkSpeed * dt
    if (distance <= step) {
      this.x = target.x
      this.y = target.y
      this.target = null
      this.activity = 'idle'
      this.walkSpeed = WALK_SPEED
      this.nextDecisionAt = now + 2500 + this.random() * 5000
      return
    }
    this.x += (dx / distance) * step
    this.y += (dy / distance) * step
    this.walkDistance += step
    if (Math.abs(dx) > 1) this.facing = dx > 0 ? 1 : -1
  }

  private decide(now: number): void {
    this.nextDecisionAt = now + 2500 + this.random() * 4500
    if (now - this.lastInputAt > SLEEP_AFTER) {
      this.activity = 'sleep'
      this.wakeAt = 0
      return
    }
    if (now - this.lastTypingAt < TYPING_QUIET || this.calm) {
      if (this.activity !== 'sit' && this.random() < 0.4) this.sit(now)
      else this.glance(now)
      return
    }
    const roll = this.random()
    if (roll < 0.5) {
      this.target = this.wanderTarget()
      this.activity = 'walk'
    } else if (roll < 0.7) {
      this.glance(now)
    } else if (roll < 0.82) {
      this.sit(now)
    } else if (roll < 0.88) {
      this.setReaction('hop', now, 700)
      this.vz = 0.5
      this.emote('note', now, 900)
    } else if (roll < 0.95 && this.popItem(now)) {
      // Popped on one of its items for a bit.
    } else {
      this.setReaction('wave', now, 1400)
    }
  }

  /**
   * Puts on one of the character's own items for a while, unless it is
   * already wearing something. Returns whether it did.
   */
  private popItem(now: number): boolean {
    const items = this.kit.idle
    if (!items.length || (this.propState && now < this.propState.until)) return false
    const prop = items[Math.floor(this.random() * items.length)]
    if (!prop) return false
    const ms = Math.min(IDLE_ITEM_MS, this.kit.brief[prop] ?? IDLE_ITEM_MS)
    this.propState = { prop, until: now + ms }
    this.emote('sparkle', now, 700)
    return true
  }

  private sit(now: number): void {
    this.activity = 'sit'
    this.activityUntil = now + 5000 + this.random() * 9000
  }

  private glance(now: number): void {
    this.glanceX = this.random() < 0.5 ? -1 : 1
    this.glanceUntil = now + 1200 + this.random() * 800
  }

  private wanderTarget(): Point {
    const limits = this.limits()
    const angle = this.random() * Math.PI * 2
    const distance = 60 + this.random() * (WANDER_RADIUS - 60)
    return {
      x: clamp(this.home.x + Math.cos(angle) * distance, limits.minX, limits.maxX),
      y: clamp(this.home.y + Math.sin(angle) * distance * 0.5, limits.minY, limits.maxY)
    }
  }

  private wake(now: number): void {
    this.activity = 'idle'
    this.wakeAt = 0
    this.setReaction('yawn', now, 1500)
    this.say('yawn', now, 1600)
    this.sound('yawn', now)
    this.nextDecisionAt = now + 4000
  }

  private enter(now: number): void {
    this.hovering = true
    this.hoverTrail.clear()
    this.countedReversals = 0
    if (this.activity === 'sleep') {
      this.wake(now)
      return
    }
    const v = this.approach.velocity(now, 60)
    const speed = Math.hypot(v.vx, v.vy)
    const pointer = this.pointer
    const towardCenter =
      pointer !== null &&
      v.vx * (this.x - pointer.x) + v.vy * (this.y - this.z - this.size.height / 2 - pointer.y) > 0
    const tickling = this.tickle > 0.5 || now - this.lastLeaveAt < 250
    if (speed > PUSH_MIN_SPEED && towardCenter && !tickling && this.activity !== 'airborne') {
      this.push(v.vx, v.vy, speed, now)
      return
    }
    // A pointer drifting over a buddy mid-performance (say, on its way to a
    // checkbox the buddy is pointing at) shouldn't derail it.
    if (this.steps.length) return
    if (this.activity === 'walk') {
      this.activity = 'idle'
      this.target = null
    }
    if (this.reaction === 'none' && now - this.lastCuriousAt > 8000) {
      this.lastCuriousAt = now
      this.setReaction('curious', now, 900)
      this.emote('question', now, 800)
    }
  }

  private leave(now: number): void {
    this.hovering = false
    this.lastLeaveAt = now
    this.hoverTrail.clear()
    this.countedReversals = 0
    this.nextDecisionAt = Math.max(this.nextDecisionAt, now + 1500)
  }

  private push(vx: number, vy: number, speed: number, now: number): void {
    this.cancelPerformance()
    const strength = Math.min(speed, MAX_THROW) * 0.8
    this.vx = (vx / speed) * strength
    this.vy = (vy / speed) * strength * 0.6
    this.vz = Math.min(0.45, strength * 0.25)
    this.activity = 'airborne'
    this.target = null
    this.facing = vx > 0 ? -1 : 1
    this.setReaction('pushed', now, 900)
    this.say('pushed', now, 1000)
    this.sound('bonk', now)
  }

  private feelHover(now: number, travelled: number): void {
    if (this.activity === 'airborne') return
    // Only brisk scrubbing tickles; a slow back-and-forth stroke is petting.
    const reversals = this.hoverTrail.reversals(now, 700)
    const brisk = this.hoverTrail.pathSpeed(now) >= TICKLE_MIN_SPEED
    if (brisk && reversals > this.countedReversals) this.tickle += reversals - this.countedReversals
    this.countedReversals = reversals

    if (this.tickle >= 2 && now >= this.tickleImmuneUntil) {
      this.reactToTickle(now)
      return
    }
    if (!brisk) {
      this.pet += travelled
      if (this.pet > 120) {
        this.cancelPerformance()
        this.setReaction('petted', now, 1200)
        this.emote('heart', now, 1000)
        this.say('petted', now, 1600)
        this.sound('purr', now, 1600)
      }
    }
  }

  private reactToTickle(now: number): void {
    this.cancelPerformance()
    if (this.activity === 'walk' || this.activity === 'sit') {
      this.activity = 'idle'
      this.target = null
    }
    if (this.tickle > TICKLE_MERCY) {
      this.setReaction('mercy', now, 1400)
      this.say('mercy', now, 1500)
      this.sound('laugh', now, 500)
    } else if (this.tickle > TICKLE_LAUGH) {
      if (this.reaction !== 'mercy') this.setReaction('laugh', now, 900)
      this.say('laugh', now, 1200)
      this.sound('laugh', now, 450)
      if (this.z === 0 && !this.calm && this.random() < 0.25) this.vz = 0.25
    } else {
      if (this.reaction !== 'laugh' && this.reaction !== 'mercy') this.setReaction('giggle', now, 800)
      this.say('giggle', now, 1100)
      this.sound('giggle', now, 380)
    }
  }

  private click(now: number): void {
    this.clicks = this.clicks.filter((t) => now - t < 1500)
    this.clicks.push(now)
    if (this.activity === 'sleep') {
      this.wake(now)
      return
    }
    if (this.activity === 'walk') {
      this.activity = 'idle'
      this.target = null
    }
    const count = this.clicks.length
    if (count >= 5) {
      this.clicks = []
      this.setReaction('dizzy', now, 1600)
      this.say('dizzy', now, 1600, true)
    } else if (count >= 3) {
      this.setReaction('annoyed', now, 1200)
      this.say('annoyed', now, 1200, true)
      this.sound('huff', now)
    } else {
      this.setReaction(count === 2 ? 'giggle' : 'boop', now, 900)
      // A small hop (~14 px) so a second click still lands on the buddy.
      if (this.z === 0 && !this.calm) this.vz = 0.28
      this.say(count === 2 ? 'giggle' : 'boop', now, 1200, true)
      if (count === 1) this.emote('exclaim', now, 600)
      this.sound(count === 2 ? 'giggle' : 'boop', now)
    }
    this.nextDecisionAt = Math.max(this.nextDecisionAt, now + 3000)
  }

  private setReaction(reaction: Reaction, now: number, duration: number): void {
    this.reaction = reaction
    this.reactionUntil = now + duration
  }

  private endReaction(now: number): void {
    const ended = this.reaction
    this.reaction = 'none'
    if (ended === 'mercy') {
      // Wriggles free and scoots away from the tickler.
      this.tickle = 0
      this.tickleImmuneUntil = now + 4000
      const away = this.pointer && this.pointer.x > this.x ? -1 : 1
      this.vx = away * 0.9
      this.vz = 0.35
      this.facing = away === 1 ? 1 : -1
      this.activity = 'airborne'
      this.say('phew', now, 1400, true)
    }
  }

  private say(kind: SpeechKind, now: number, duration: number, force = false): void {
    const current = this.speechState
    if (current && now < current.until && !force) {
      // Keep one bubble while a gesture continues, but refresh its wording
      // every so often so a long tickle doesn't repeat the same line.
      if (current.kind === kind && now - current.since < 1200) {
        current.until = Math.max(current.until, now + duration)
        return
      }
      if (current.kind !== kind && now - current.since < 500) return
    }
    this.speechState = { kind, text: null, seq: ++this.speechSeq, since: now, until: now + duration }
  }

  /** A line of the buddy's own words, shown for long enough to read. */
  private sayLine(text: string, now: number, duration?: number): void {
    const ms = duration ?? clamp(1600 + text.length * 50, 2000, 5500)
    this.speechState = { kind: null, text, seq: ++this.speechSeq, since: now, until: now + ms }
  }

  private gestureAt(now: number): Gesture | null {
    return this.gestureState && now < this.gestureState.until ? this.gestureState.gesture : null
  }

  private runSteps(now: number): void {
    for (let step = this.steps[0]; step; step = this.steps[0]) {
      if (!this.stepStarted) {
        this.stepStarted = true
        this.startStep(step, now)
      }
      if (!this.stepDone(step, now)) return
      this.steps.shift()
      this.stepStarted = false
    }
  }

  private startStep(step: Step, now: number): void {
    switch (step.do) {
      case 'goto': {
        if (this.calm) return
        const limits = this.limits()
        const to = {
          x: clamp(step.to.x, limits.minX, limits.maxX),
          y: clamp(step.to.y, limits.minY, limits.maxY)
        }
        this.target = to
        this.activity = 'walk'
        this.walkSpeed = RUN_SPEED
        this.stepDeadline = now + Math.hypot(to.x - this.x, to.y - this.y) / RUN_SPEED + 1500
        return
      }
      case 'face':
        this.faceToward(step.toward)
        return
      case 'gesture':
        if (step.toward) this.faceToward(step.toward)
        this.gestureState = { gesture: step.gesture, until: now + step.ms }
        if (step.gesture === 'cheer') {
          if (this.z === 0 && !this.calm) this.vz = 0.4
          this.emote('sparkle', now, 900)
        } else if (step.gesture === 'think') {
          this.emote('question', now, Math.min(step.ms, 1500))
        }
        return
      case 'say':
        this.sayLine(step.text, now, step.ms)
        return
      case 'wear': {
        if (!step.prop) {
          this.propState = null
          return
        }
        // Reactions ask for the generic party hat and glasses; each character
        // wears its own item instead, some of them only for a moment.
        const prop = kitItem(this.kit, step.prop)
        const brief = this.kit.brief[prop]
        const ms = brief !== undefined ? Math.min(step.ms ?? brief, brief) : step.ms
        this.propState = { prop, until: ms ? now + ms : Infinity }
        return
      }
      case 'sound':
        this.sound(step.sound, now)
        return
      case 'cue':
        step.fn()
        return
      case 'wait':
        this.stepDeadline = now + step.ms
    }
  }

  private stepDone(step: Step, now: number): boolean {
    switch (step.do) {
      case 'goto':
        if (this.activity === 'walk' && now < this.stepDeadline) return false
        if (this.activity === 'walk') {
          this.activity = 'idle'
          this.target = null
          this.walkSpeed = WALK_SPEED
        }
        return true
      case 'gesture':
        return this.gestureAt(now) === null
      case 'wait':
        return now >= this.stepDeadline
      default:
        return true
    }
  }

  private faceToward(point: Point): void {
    if (Math.abs(point.x - this.x) > 2) this.facing = point.x > this.x ? 1 : -1
  }

  private emote(kind: EmoteKind, now: number, duration: number): void {
    this.emoteState = { kind, until: now + duration }
  }

  private sound(kind: SoundKind, now: number, minGap = 250): void {
    if (now - (this.lastSoundAt.get(kind) ?? -Infinity) < minGap) return
    this.lastSoundAt.set(kind, now)
    this.soundQueue.push(kind)
  }

  private pose(now: number): Pose {
    const pose: Pose = { ...DEFAULT_POSE }
    const blinking = now < this.blinkUntil
    const fastFlip = (Math.floor(now / 120) % 2) as 0 | 1

    // Eyes follow a nearby pointer; otherwise the occasional idle glance.
    if (this.pointer && this.activity !== 'sleep') {
      const dx = this.pointer.x - this.x
      const dy = this.pointer.y - (this.y - this.z - this.size.height / 2)
      if (Math.hypot(dx, dy) < 320) {
        const lookX = Math.abs(dx) < 12 ? 0 : dx > 0 ? 1 : -1
        pose.lookX = (lookX * this.facing) as -1 | 0 | 1
        pose.lookY = dy < -40 ? -1 : 0
      }
    } else if (now < this.glanceUntil) {
      pose.lookX = this.glanceX
    }

    switch (this.activity) {
      case 'walk': {
        const step = Math.floor(this.walkDistance / 7) % 4
        pose.legs = step === 1 ? 'stepLeft' : step === 3 ? 'stepRight' : 'stand'
        pose.antennaPhase = (step % 2) as 0 | 1
        break
      }
      case 'sit':
        pose.legs = 'tuck'
        break
      case 'sleep':
        pose.legs = 'tuck'
        pose.eyes = 'blink'
        pose.lookX = 0
        pose.lookY = 0
        break
      case 'held':
        pose.legs = 'dangle'
        pose.arms = 'out'
        pose.eyes = this.shake >= 4 ? 'dizzy' : 'wide'
        pose.mouth = this.shake >= 4 ? 'wobble' : 'o'
        pose.antennaPhase = fastFlip
        break
      case 'airborne':
        pose.legs = this.z > 0 ? 'dangle' : 'stand'
        pose.arms = 'out'
        pose.eyes = 'wide'
        pose.mouth = 'o'
        break
      case 'idle':
        if (this.hovering) pose.mouth = 'smile'
        break
    }

    switch (this.gestureAt(now)) {
      case 'point':
        pose.arms = 'point'
        pose.eyes = 'open'
        pose.lookX = 1
        pose.lookY = 0
        pose.mouth = 'smile'
        break
      case 'cheer':
        pose.arms = 'up'
        pose.eyes = 'happy'
        pose.mouth = 'laugh'
        pose.blush = true
        pose.antennaPhase = fastFlip
        break
      case 'shrug':
        pose.arms = 'shrug'
        pose.eyes = 'lidded'
        pose.lookX = 0
        pose.mouth = 'wobble'
        break
      case 'think':
        pose.eyes = 'open'
        pose.lookX = 1
        pose.lookY = -1
        pose.mouth = 'flat'
        break
      case 'wave':
        pose.arms = 'wave'
        pose.armPhase = (Math.floor(now / 220) % 2) as 0 | 1
        pose.eyes = 'happy'
        pose.mouth = 'smile'
        break
      case null:
        break
    }
    if (this.propState && now < this.propState.until) pose.prop = this.propState.prop
    else if (this.activity === 'sleep' && this.kit.sleep) pose.prop = this.kit.sleep

    switch (this.reaction) {
      case 'curious':
        pose.eyes = 'open'
        break
      case 'boop':
        pose.eyes = now < this.reactionUntil - 600 ? 'wide' : 'happy'
        pose.mouth = 'o'
        pose.arms = 'up'
        pose.blush = true
        break
      case 'giggle':
        pose.eyes = 'happy'
        pose.mouth = 'smile'
        pose.blush = true
        pose.antennaPhase = fastFlip
        break
      case 'laugh':
        pose.eyes = 'squint'
        pose.mouth = 'laugh'
        pose.arms = 'up'
        pose.blush = true
        pose.antennaPhase = fastFlip
        break
      case 'mercy':
        pose.eyes = 'squint'
        pose.mouth = 'laugh'
        pose.arms = 'out'
        pose.blush = true
        pose.sweat = true
        pose.antennaPhase = fastFlip
        break
      case 'petted':
        pose.eyes = 'happy'
        pose.mouth = 'smile'
        pose.blush = true
        break
      case 'pushed':
        pose.eyes = 'wide'
        pose.mouth = 'o'
        pose.arms = 'out'
        break
      case 'bonk':
        pose.eyes = 'squint'
        pose.mouth = 'wobble'
        pose.sweat = true
        break
      case 'annoyed':
        pose.eyes = 'lidded'
        pose.mouth = 'flat'
        pose.sweat = true
        break
      case 'dizzy':
        pose.eyes = 'dizzy'
        pose.mouth = 'wobble'
        break
      case 'yawn':
        pose.eyes = 'blink'
        pose.mouth = 'o'
        pose.arms = 'up'
        break
      case 'wave':
        pose.eyes = 'happy'
        pose.mouth = 'smile'
        pose.arms = 'wave'
        pose.armPhase = (Math.floor(now / 220) % 2) as 0 | 1
        break
      case 'hop':
        pose.eyes = 'happy'
        pose.mouth = 'smile'
        pose.arms = 'up'
        break
      case 'none':
        break
    }

    if (blinking && pose.eyes === 'open') pose.eyes = 'blink'
    return pose
  }
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))
