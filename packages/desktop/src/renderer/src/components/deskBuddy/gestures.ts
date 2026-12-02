export interface PointerSample {
  x: number
  y: number
  /** Milliseconds, same clock as every other timestamp passed in. */
  t: number
}

export interface Velocity {
  /** px per ms */
  vx: number
  vy: number
}

/**
 * Recent pointer positions, used to tell a stroke from a scrub from a flick.
 * Samples older than the window are dropped as new ones arrive.
 */
export class PointerTrail {
  private samples: PointerSample[] = []

  constructor(private readonly windowMs = 900) {}

  add(x: number, y: number, t: number): void {
    this.samples.push({ x, y, t })
    const cutoff = t - this.windowMs
    while (this.samples.length > 2 && (this.samples[0]?.t ?? t) < cutoff) this.samples.shift()
  }

  clear(): void {
    this.samples = []
  }

  private recent(now: number, spanMs: number): PointerSample[] {
    return this.samples.filter((s) => s.t >= now - spanMs)
  }

  /** Average velocity over the last `spanMs`; zero with fewer than two samples. */
  velocity(now: number, spanMs = 90): Velocity {
    const recent = this.recent(now, spanMs)
    const first = recent[0]
    const last = recent[recent.length - 1]
    if (!first || !last || first === last) return { vx: 0, vy: 0 }
    const dt = Math.max(1, last.t - first.t)
    return { vx: (last.x - first.x) / dt, vy: (last.y - first.y) / dt }
  }

  speed(now: number, spanMs = 90): number {
    const { vx, vy } = this.velocity(now, spanMs)
    return Math.hypot(vx, vy)
  }

  /** Path length over the last `spanMs` divided by that time: high for a scrub even though it goes nowhere. */
  pathSpeed(now: number, spanMs = 250): number {
    const recent = this.recent(now, spanMs)
    const first = recent[0]
    const last = recent[recent.length - 1]
    if (!first || !last || first === last) return 0
    let distance = 0
    let previous = first
    for (const sample of recent) {
      distance += Math.hypot(sample.x - previous.x, sample.y - previous.y)
      previous = sample
    }
    return distance / Math.max(1, last.t - first.t)
  }

  /**
   * Back-and-forth direction changes in the last `spanMs`, on whichever axis
   * has more of them. A change only counts once the pointer has travelled
   * `minTravel` px back from its furthest point, so hand jitter is ignored.
   */
  reversals(now: number, spanMs: number, minTravel = 5): number {
    const recent = this.recent(now, spanMs)
    const count = (axis: 'x' | 'y'): number => {
      if (recent.length < 3) return 0
      let dir = 0
      let anchor = recent[0]?.[axis] ?? 0
      let changes = 0
      for (const sample of recent) {
        const value = sample[axis]
        if (dir === 0) {
          if (Math.abs(value - anchor) >= minTravel) {
            dir = Math.sign(value - anchor)
            anchor = value
          }
        } else if ((value - anchor) * dir > 0) {
          anchor = value
        } else if ((anchor - value) * dir >= minTravel) {
          changes++
          dir = -dir
          anchor = value
        }
      }
      return changes
    }
    return Math.max(count('x'), count('y'))
  }
}
