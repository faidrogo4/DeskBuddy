/** Shared painting helpers for the animated theme scenes. Units are CSS pixels. */

export type Ctx = CanvasRenderingContext2D
export type Rand = () => number

/** Deterministic PRNG so a scene's layout survives resizes and reloads. */
export const seeded = (seed: number): Rand => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const between = (rand: Rand, min: number, max: number): number => min + rand() * (max - min)

export const wrap = (value: number, min: number, max: number): number => {
  const span = max - min
  return ((((value - min) % span) + span) % span) + min
}

export const TAU = Math.PI * 2

export const vertical = (ctx: Ctx, y0: number, y1: number, stops: ReadonlyArray<[number, string]>): CanvasGradient => {
  const gradient = ctx.createLinearGradient(0, y0, 0, y1)
  for (const [offset, color] of stops) gradient.addColorStop(offset, color)
  return gradient
}

export const fillSky = (ctx: Ctx, w: number, h: number, stops: ReadonlyArray<[number, string]>): void => {
  ctx.fillStyle = vertical(ctx, 0, h, stops)
  ctx.fillRect(0, 0, w, h)
}

/** `color` (an rgba() string) with its alpha set to 0. */
const clearOf = (color: string): string => color.replace(/,\s*[\d.]+\)$/, ',0)')

/** A soft round glow: `color` (rgba) at the center fading to transparent at `r`. */
export const glow = (ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void => {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r)
  gradient.addColorStop(0, color)
  // Fade to the same hue: canvas interpolates unpremultiplied, so fading to
  // transparent black would leave a gray ring around every glow.
  gradient.addColorStop(1, clearOf(color))
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
  ctx.restore()
}

/** [frequency in cycles across the width, phase, share of the amplitude] */
export type Wave = readonly [number, number, number]

export const ridgeY = (x: number, w: number, baseY: number, amp: number, waves: readonly Wave[]): number =>
  baseY - waves.reduce((sum, [freq, phase, share]) => sum + Math.sin((x / w) * freq * TAU + phase) * amp * share, 0)

/** Fill everything below a gently rolling ridge line. */
export const fillRidge = (
  ctx: Ctx,
  w: number,
  h: number,
  baseY: number,
  amp: number,
  waves: readonly Wave[],
  fill: string | CanvasGradient
): void => {
  ctx.beginPath()
  ctx.moveTo(0, h)
  for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, ridgeY(x, w, baseY, amp, waves))
  ctx.lineTo(w, h)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

/** A storybook cumulus: overlapping puffs, lit from above with a soft shaded base. */
export const cloud = (ctx: Ctx, x: number, y: number, scale: number, light: string, shade: string): void => {
  const puffs: ReadonlyArray<[number, number, number]> = [
    [-1.6, 0.25, 0.9],
    [-0.8, -0.25, 1.15],
    [0.1, -0.5, 1.35],
    [1.0, -0.2, 1.1],
    [1.75, 0.25, 0.85]
  ]
  ctx.save()
  ctx.fillStyle = shade
  for (const [dx, dy, r] of puffs) {
    ctx.beginPath()
    ctx.arc(x + dx * 30 * scale, y + dy * 30 * scale + 6 * scale, r * 30 * scale, 0, TAU)
    ctx.fill()
  }
  ctx.fillStyle = light
  for (const [dx, dy, r] of puffs) {
    ctx.beginPath()
    ctx.arc(x + dx * 30 * scale, y + dy * 30 * scale - 2 * scale, r * 28 * scale, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

/** An offscreen layer painted once per size and reused every frame. */
export const makeLayer = (w: number, h: number, ratio: number, paint: (ctx: Ctx) => void): HTMLCanvasElement => {
  const layer = document.createElement('canvas')
  layer.width = Math.max(1, Math.round(w * ratio))
  layer.height = Math.max(1, Math.round(h * ratio))
  const ctx = layer.getContext('2d') as Ctx
  ctx.scale(ratio, ratio)
  paint(ctx)
  return layer
}

export interface SceneDef<S> {
  /** Lay out the scene for a size. Called again on every resize. */
  init(w: number, h: number, rand: Rand): S
  /** Painted once per size, behind everything animated. */
  back(ctx: Ctx, w: number, h: number, s: S): void
  /** Animated content drawn over `back`. `t` and `dt` are in seconds. */
  frame(ctx: Ctx, w: number, h: number, s: S, t: number, dt: number): void
  /** Painted once per size, over `frame` (foreground silhouettes). */
  front?(ctx: Ctx, w: number, h: number, s: S): void
  /** Animated content over `front`. */
  over?(ctx: Ctx, w: number, h: number, s: S, t: number, dt: number): void
}

export interface Scene {
  resize(w: number, h: number, ratio: number): void
  render(t: number, dt: number): void
}

export const defineScene =
  <S>(seed: number, def: SceneDef<S>) =>
    (ctx: Ctx): Scene => {
      let w = 0
      let h = 0
      let state: S
      let back: HTMLCanvasElement
      let front: HTMLCanvasElement | null = null
      return {
        resize(width, height, ratio) {
          w = width
          h = height
          state = def.init(w, h, seeded(seed))
          back = makeLayer(w, h, ratio, (layer) => def.back(layer, w, h, state))
          front = def.front ? makeLayer(w, h, ratio, (layer) => def.front?.(layer, w, h, state)) : null
        },
        render(t, dt) {
          if (!w || !h) return
          ctx.drawImage(back, 0, 0, w, h)
          def.frame(ctx, w, h, state, t, dt)
          if (front) ctx.drawImage(front, 0, 0, w, h)
          def.over?.(ctx, w, h, state, t, dt)
        }
      }
    }
