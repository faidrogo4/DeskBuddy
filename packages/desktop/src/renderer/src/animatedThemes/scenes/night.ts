import {
  TAU,
  between,
  defineScene,
  fillRidge,
  fillSky,
  glow,
  ridgeY,
  vertical,
  wrap,
  type Ctx,
  type Rand,
  type Wave
} from '../paint'

interface Star {
  x: number
  y: number
  r: number
  phase: number
  speed: number
}

const makeStars = (rand: Rand, w: number, h: number, density: number, maxY: number): Star[] =>
  Array.from({ length: Math.round((w * h) / density) }, () => ({
    x: rand() * w,
    y: rand() * h * maxY,
    r: between(rand, 0.4, 1.4),
    phase: rand() * TAU,
    speed: between(rand, 0.4, 1.6)
  }))

const drawStars = (ctx: Ctx, stars: readonly Star[], t: number, color = '#fff8e6'): void => {
  ctx.fillStyle = color
  for (const star of stars) {
    ctx.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * star.speed + star.phase))
    ctx.beginPath()
    ctx.arc(star.x, star.y, star.r, 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

interface Puff {
  age: number
  drift: number
}

/** Chimney smoke: puffs rise, widen and fade over `life` seconds. */
const drawSmoke = (ctx: Ctx, x: number, y: number, puffs: Puff[], dt: number, color: string, life = 7): void => {
  for (const puff of puffs) puff.age = (puff.age + dt) % life
  for (const puff of puffs) {
    const k = puff.age / life
    ctx.globalAlpha = 0.22 * (1 - k)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x + Math.sin(puff.age * 0.8 + puff.drift) * 6 + k * 28, y - k * 90, 4 + k * 16, 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

const makePuffs = (rand: Rand, count = 9, life = 7): Puff[] =>
  Array.from({ length: count }, (_, i) => ({ age: (i / count) * life, drift: rand() * TAU }))

/** A small storybook cottage sitting on the ground at (x, ground). */
const cottage = (ctx: Ctx, x: number, ground: number, s: number, wall: string, roof: string): void => {
  ctx.fillStyle = wall
  ctx.fillRect(x - 26 * s, ground - 30 * s, 52 * s, 32 * s)
  ctx.fillStyle = roof
  ctx.beginPath()
  ctx.moveTo(x - 34 * s, ground - 28 * s)
  ctx.lineTo(x, ground - 56 * s)
  ctx.lineTo(x + 34 * s, ground - 28 * s)
  ctx.closePath()
  ctx.fill()
  ctx.fillRect(x + 12 * s, ground - 58 * s, 8 * s, 18 * s)
}

const cottageWindow = (ctx: Ctx, x: number, ground: number, s: number, t: number, color: string): void => {
  const flicker = 0.85 + 0.15 * Math.sin(t * 3.1) * Math.sin(t * 1.7)
  glow(ctx, x - 10 * s, ground - 16 * s, 40 * s, color, 0.35 * flicker)
  ctx.globalAlpha = flicker
  ctx.fillStyle = color
  ctx.fillRect(x - 16 * s, ground - 22 * s, 11 * s, 11 * s)
  ctx.fillRect(x + 4 * s, ground - 22 * s, 11 * s, 11 * s)
  ctx.globalAlpha = 1
}

interface Shooting {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
}

const NEAR_HILL: readonly Wave[] = [
  [1.1, 0.4, 0.6],
  [2.7, 1.9, 0.3],
  [5.3, 0.2, 0.1]
]

export const starfall = defineScene(11, {
  init(w, h, rand) {
    return {
      stars: makeStars(rand, w, h, 3200, 0.8),
      shooting: [] as Shooting[],
      nextShot: 2,
      puffs: makePuffs(rand),
      houseX: w - 70
    }
  },
  back(ctx, w, h) {
    fillSky(ctx, w, h, [
      [0, '#090e22'],
      [0.5, '#18204a'],
      [0.82, '#3a3566'],
      [1, '#5a4775']
    ])
    ctx.save()
    ctx.translate(w * 0.5, h * 0.32)
    ctx.rotate(-0.32)
    const band = ctx.createLinearGradient(0, -h * 0.14, 0, h * 0.14)
    band.addColorStop(0, 'rgba(190,180,255,0)')
    band.addColorStop(0.5, 'rgba(190,180,255,0.09)')
    band.addColorStop(1, 'rgba(190,180,255,0)')
    ctx.fillStyle = band
    ctx.fillRect(-w, -h * 0.14, w * 2, h * 0.28)
    ctx.restore()
    const moonX = w - 80
    glow(ctx, moonX, h * 0.15, 110, 'rgba(255,236,190,0.4)')
    ctx.fillStyle = '#fbefcf'
    ctx.beginPath()
    ctx.arc(moonX, h * 0.15, 26, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#121a3e'
    ctx.beginPath()
    ctx.arc(moonX + 11, h * 0.15 - 7, 23, 0, TAU)
    ctx.fill()
  },
  frame(ctx, w, h, s, t, dt) {
    drawStars(ctx, s.stars, t)
    s.nextShot -= dt
    if (s.nextShot <= 0) {
      s.nextShot = 3 + Math.random() * 5
      const speed = 520 + Math.random() * 260
      s.shooting.push({
        x: w * (0.15 + Math.random() * 0.7),
        y: h * (0.04 + Math.random() * 0.3),
        vx: -speed * 0.82,
        vy: speed * 0.45,
        age: 0,
        life: 0.9 + Math.random() * 0.5
      })
    }
    for (const star of s.shooting) {
      star.age += dt
      const k = star.age / star.life
      const x = star.x + star.vx * star.age
      const y = star.y + star.vy * star.age
      const tail = ctx.createLinearGradient(x, y, x - star.vx * 0.16, y - star.vy * 0.16)
      tail.addColorStop(0, `rgba(255,245,215,${0.95 * (1 - k)})`)
      tail.addColorStop(1, 'rgba(255,245,215,0)')
      ctx.strokeStyle = tail
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - star.vx * 0.16, y - star.vy * 0.16)
      ctx.stroke()
    }
    s.shooting = s.shooting.filter((star) => star.age < star.life)
  },
  front(ctx, w, h, s) {
    fillRidge(ctx, w, h, h * 0.8, h * 0.05, [[1.6, 1.2, 0.7], [3.9, 0.3, 0.3]], '#232650')
    fillRidge(ctx, w, h, h * 0.88, h * 0.05, NEAR_HILL, '#121531')
    cottage(ctx, s.houseX, ridgeY(s.houseX, w, h * 0.88, h * 0.05, NEAR_HILL) + 4, 1, '#1a1c3a', '#0c0e22')
  },
  over(ctx, w, h, s, t, dt) {
    const ground = ridgeY(s.houseX, w, h * 0.88, h * 0.05, NEAR_HILL) + 4
    cottageWindow(ctx, s.houseX, ground, 1, t, 'rgba(255,207,122,1)')
    drawSmoke(ctx, s.houseX + 16, ground - 60, s.puffs, dt, '#c9c4e8')
  }
})

// The aurora is painted at this fraction of the window size and scaled up:
// the upscale's smoothing turns column steps into a soft glow, at 1/16 of
// the pixels.
const AURORA_SCALE = 0.25

export const aurora = defineScene(23, {
  init(w, h, rand) {
    const low = document.createElement('canvas')
    low.width = Math.max(1, Math.ceil(w * AURORA_SCALE))
    low.height = Math.max(1, Math.ceil(h * AURORA_SCALE))
    return { stars: makeStars(rand, w, h, 3600, 0.7), low }
  },
  back(ctx, w, h) {
    fillSky(ctx, w, h, [
      [0, '#050c18'],
      [0.6, '#0b1a2c'],
      [1, '#10283a']
    ])
  },
  frame(ctx, w, h, s, t) {
    drawStars(ctx, s.stars, t, '#e8f4ff')
    const low = s.low.getContext('2d') as Ctx
    const lw = s.low.width
    const lh = s.low.height
    low.clearRect(0, 0, lw, lh)
    low.globalCompositeOperation = 'lighter'
    // Each ribbon is a run of thin vertical strokes whose base follows a slow wave.
    const ribbons: ReadonlyArray<[number, number, string, string]> = [
      [0.22, 0.0, 'rgba(110,240,190,', 'rgba(80,200,255,'],
      [0.3, 2.1, 'rgba(150,120,255,', 'rgba(110,240,190,'],
      [0.16, 4.2, 'rgba(90,220,230,', 'rgba(170,120,255,']
    ]
    for (const [baseY, phase, top, bottom] of ribbons) {
      for (let x = 0; x < lw; x += 2) {
        const u = x / lw
        const y = lh * (baseY + 0.06 * Math.sin(u * 5 + t * 0.15 + phase) + 0.03 * Math.sin(u * 13 - t * 0.27 + phase))
        const height = lh * (0.18 + 0.08 * Math.sin(u * 7 + t * 0.2 + phase))
        const strength = 0.5 + 0.5 * Math.sin(u * 9 + t * 0.35 + phase * 2)
        const gradient = low.createLinearGradient(0, y - height, 0, y)
        gradient.addColorStop(0, `${top}0)`)
        gradient.addColorStop(0.7, `${top}${0.1 * strength})`)
        gradient.addColorStop(1, `${bottom}${0.22 * strength})`)
        low.fillStyle = gradient
        low.fillRect(x, y - height, 2, height)
      }
    }
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    // Ribbons never reach below mid-window, so only the top half is composited.
    ctx.drawImage(s.low, 0, 0, lw, lh / 2, 0, 0, w, (lh / 2) * (h / lh))
    ctx.restore()
  },
  front(ctx, w, h) {
    const peaks: readonly Wave[] = [
      [2.1, 0.5, 0.55],
      [4.6, 2.2, 0.3],
      [9.3, 1.1, 0.15]
    ]
    fillRidge(ctx, w, h, h * 0.8, h * 0.11, peaks, '#162536')
    // Snow caps: the same ridge, clipped to the band just under the crest.
    ctx.save()
    ctx.beginPath()
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, ridgeY(x, w, h * 0.8, h * 0.11, peaks))
    ctx.lineTo(w, h * 0.72)
    ctx.lineTo(0, h * 0.72)
    ctx.closePath()
    ctx.clip()
    fillRidge(ctx, w, h, h * 0.8, h * 0.11, peaks, 'rgba(220,235,245,0.55)')
    ctx.restore()
    fillRidge(ctx, w, h, h * 0.9, h * 0.03, [[1.3, 0.7, 1]], '#0a1520')
    ctx.fillStyle = 'rgba(120,220,200,0.06)'
    ctx.fillRect(0, h * 0.9, w, h * 0.1)
  }
})

interface Firefly {
  x: number
  y: number
  phase: number
  speed: number
  radius: number
}

export const fireflies = defineScene(37, {
  init(w, h, rand) {
    const trees = Array.from({ length: Math.ceil(w / 70) + 2 }, (_, i) => ({
      x: i * 70 + between(rand, -20, 20),
      height: between(rand, 0.35, 0.6) * h,
      width: between(rand, 38, 60)
    }))
    const flies: Firefly[] = Array.from({ length: 46 }, () => ({
      x: rand() * w,
      y: between(rand, 0.45, 0.95) * h,
      phase: rand() * TAU,
      speed: between(rand, 0.2, 0.5),
      radius: between(rand, 40, 110)
    }))
    return { trees, flies }
  },
  back(ctx, w, h, s) {
    fillSky(ctx, w, h, [
      [0, '#132631'],
      [0.55, '#10211c'],
      [1, '#0a1410']
    ])
    glow(ctx, w * 0.78, h * 0.12, 160, 'rgba(210,235,220,0.12)')
    ctx.fillStyle = '#122a22'
    for (const tree of s.trees) {
      ctx.beginPath()
      ctx.moveTo(tree.x - tree.width * 0.6, h)
      ctx.lineTo(tree.x, h - tree.height * 1.15)
      ctx.lineTo(tree.x + tree.width * 0.6, h)
      ctx.fill()
    }
  },
  frame(ctx, w, h, s, t) {
    // Low mist drifting across the forest floor.
    for (let i = 0; i < 3; i++) {
      const x = wrap(t * (12 + i * 5) + i * w * 0.4, -w * 0.5, w * 1.5)
      glow(ctx, x, h * (0.86 + i * 0.04), w * 0.35, 'rgba(180,220,200,0.07)')
    }
    for (const fly of s.flies) {
      const x = fly.x + Math.sin(t * fly.speed + fly.phase) * fly.radius
      const y = fly.y + Math.sin(t * fly.speed * 1.3 + fly.phase * 2) * fly.radius * 0.35
      const pulse = Math.max(0, Math.sin(t * 1.4 + fly.phase * 3))
      glow(ctx, x, y, 16, 'rgba(240,240,140,0.55)', pulse)
      ctx.globalAlpha = 0.4 + 0.6 * pulse
      ctx.fillStyle = '#fbf7b0'
      ctx.beginPath()
      ctx.arc(x, y, 1.8, 0, TAU)
      ctx.fill()
      ctx.globalAlpha = 1
    }
  },
  front(ctx, w, h, s) {
    ctx.fillStyle = '#07100c'
    for (const tree of s.trees) {
      if (tree.x % 3 > 1) continue
      ctx.beginPath()
      ctx.moveTo(tree.x - tree.width, h)
      ctx.lineTo(tree.x + 10, h - tree.height * 0.75)
      ctx.lineTo(tree.x + tree.width + 10, h)
      ctx.fill()
    }
    fillRidge(ctx, w, h, h * 0.95, 10, [[3, 0.3, 1]], '#060d0a')
  }
})

interface Flake {
  x: number
  y: number
  r: number
  speed: number
  sway: number
}

export const snowCabin = defineScene(53, {
  init(w, h, rand) {
    const flakes: Flake[] = Array.from({ length: Math.round((w * h) / 6500) }, () => {
      const depth = rand()
      return {
        x: rand() * w,
        y: rand() * h,
        r: 0.8 + depth * 2.2,
        speed: 14 + depth * 36,
        sway: rand() * TAU
      }
    })
    const pines = Array.from({ length: 14 }, () => ({
      x: rand() * w,
      size: between(rand, 0.6, 1.3)
    }))
    return { flakes, pines, puffs: makePuffs(rand), houseX: w - 80 }
  },
  back(ctx, w, h, s) {
    fillSky(ctx, w, h, [
      [0, '#141d30'],
      [0.6, '#2b3a58'],
      [1, '#4a5878']
    ])
    fillRidge(ctx, w, h, h * 0.7, h * 0.08, [[1.7, 2.0, 0.6], [4.1, 0.6, 0.4]], '#3a4866')
    fillRidge(ctx, w, h, h * 0.8, h * 0.03, [[1.2, 0.2, 1]], '#c9d4e4')
    for (const pine of s.pines) {
      const ground = h * 0.8 - Math.sin((pine.x / w) * 1.2 * TAU + 0.2) * h * 0.03
      ctx.fillStyle = '#1e2b40'
      for (let tier = 0; tier < 3; tier++) {
        const width = (26 - tier * 6) * pine.size
        const top = ground - (30 + tier * 18) * pine.size
        ctx.beginPath()
        ctx.moveTo(pine.x - width, ground - tier * 16 * pine.size)
        ctx.lineTo(pine.x, top)
        ctx.lineTo(pine.x + width, ground - tier * 16 * pine.size)
        ctx.fill()
      }
    }
  },
  frame(ctx, w, h, s, t, dt) {
    ctx.fillStyle = '#f4f8ff'
    for (const flake of s.flakes) {
      flake.y += flake.speed * dt
      if (flake.y > h + 4) {
        flake.y = -4
        flake.x = Math.random() * w
      }
      ctx.globalAlpha = 0.5 + flake.r * 0.15
      ctx.beginPath()
      ctx.arc(flake.x + Math.sin(t * 0.6 + flake.sway) * 14, flake.y, flake.r, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  },
  front(ctx, w, h, s) {
    fillRidge(ctx, w, h, h * 0.92, h * 0.025, [[0.9, 1.4, 1]], '#e6edf6')
    cottage(ctx, s.houseX, h * 0.92 + 2, 1.3, '#5a3b2c', '#e9eff7')
  },
  over(ctx, w, h, s, t, dt) {
    cottageWindow(ctx, s.houseX, h * 0.92 + 2, 1.3, t, 'rgba(255,195,110,1)')
    drawSmoke(ctx, s.houseX + 21, h * 0.92 - 74, s.puffs, dt, '#dfe6f2')
  }
})

interface Building {
  x: number
  width: number
  height: number
  windows: Array<{ x: number; y: number; on: number }>
}

export const rooftop = defineScene(71, {
  init(w, h, rand) {
    const buildings: Building[] = []
    for (let x = -10; x < w + 10;) {
      const width = between(rand, 50, 110)
      const height = between(rand, 0.12, 0.3) * h
      const windows: Building['windows'] = []
      for (let wy = 14; wy < height - 14; wy += 22) {
        for (let wx = 10; wx < width - 14; wx += 18) {
          if (rand() < 0.55) windows.push({ x: wx, y: wy, on: rand() * 40 })
        }
      }
      buildings.push({ x, width, height, windows })
      x += width + between(rand, 2, 10)
    }
    const birds = Array.from({ length: 5 }, () => ({ x: rand() * w, y: between(rand, 0.1, 0.35) * h, speed: between(rand, 16, 30) }))
    const lights = Array.from({ length: 22 }, (_, i) => ({ u: i / 21, phase: rand() * TAU }))
    return { buildings, birds, lights }
  },
  back(ctx, w, h) {
    fillSky(ctx, w, h, [
      [0, '#2e2152'],
      [0.35, '#7a3f78'],
      [0.6, '#d0637a'],
      [0.78, '#f4a56b'],
      [1, '#f9cf8f']
    ])
    glow(ctx, w - 90, h * 0.72, h * 0.45, 'rgba(255,214,150,0.55)')
    ctx.fillStyle = '#ffe3b0'
    ctx.beginPath()
    ctx.arc(w - 90, h * 0.72, h * 0.07, 0, TAU)
    ctx.fill()
  },
  frame(ctx, w, h, s, t, dt) {
    // Long, flat sunset clouds drifting left to right.
    for (let i = 0; i < 4; i++) {
      const x = wrap(t * (5 + i * 2) + i * 330, -400, w + 400)
      const y = h * (0.22 + i * 0.1)
      ctx.fillStyle = `rgba(255,${190 - i * 20},${170 - i * 10},0.22)`
      ctx.beginPath()
      ctx.ellipse(x, y, 220 - i * 25, 10 + i * 2, 0, 0, TAU)
      ctx.fill()
    }
    ctx.strokeStyle = 'rgba(50,25,60,0.7)'
    ctx.lineWidth = 1.6
    for (const bird of s.birds) {
      bird.x = wrap(bird.x + bird.speed * dt, -20, w + 20)
      const flap = Math.sin(t * 6 + bird.x * 0.05) * 3
      ctx.beginPath()
      ctx.moveTo(bird.x - 7, bird.y - flap)
      ctx.quadraticCurveTo(bird.x - 3, bird.y - 2, bird.x, bird.y)
      ctx.quadraticCurveTo(bird.x + 3, bird.y - 2, bird.x + 7, bird.y - flap)
      ctx.stroke()
    }
  },
  front(ctx, w, h, s) {
    ctx.fillStyle = '#2a1b3a'
    for (const b of s.buildings) {
      ctx.fillRect(b.x, h - b.height, b.width, b.height)
    }
  },
  over(ctx, w, h, s, t) {
    // Windows light up one by one as dusk settles, then stay on.
    ctx.fillStyle = '#ffcf86'
    for (const b of s.buildings) {
      for (const win of b.windows) {
        if (t < win.on) continue
        ctx.globalAlpha = Math.min(1, (t - win.on) / 2) * 0.85
        ctx.fillRect(b.x + win.x, h - b.height + win.y, 8, 10)
      }
    }
    ctx.globalAlpha = 1
    // String lights sagging across the nearest rooftop.
    const y0 = h * 0.9
    ctx.strokeStyle = 'rgba(20,10,25,0.8)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (const light of s.lights) ctx.lineTo(light.u * w, y0 + Math.sin(light.u * Math.PI * 3) * 14)
    ctx.stroke()
    for (const light of s.lights) {
      const y = y0 + Math.sin(light.u * Math.PI * 3) * 14 + 4
      const twinkle = 0.6 + 0.4 * Math.sin(t * 2 + light.phase)
      glow(ctx, light.u * w, y, 12, 'rgba(255,210,140,0.7)', twinkle)
    }
  }
})

/** The vanishing point's height, as a share of the window, for the neon grid. */
const HORIZON = 0.62

export const neonGrid = defineScene(251, {
  init(w, h, rand) {
    const stars: Star[] = Array.from({ length: Math.round((w * h) / 5200) }, () => ({
      x: rand() * w,
      y: rand() * h * HORIZON * 0.85,
      r: between(rand, 0.4, 1.3),
      phase: rand() * TAU,
      speed: between(rand, 0.6, 1.8)
    }))
    // Jagged mountains along the horizon, taller toward both edges so the sun stays clear.
    const peaks: Array<[number, number]> = []
    for (let x = -20; x <= w + 40; x += between(rand, 30, 70)) {
      const edge = Math.abs(x / w - 0.5) * 2
      peaks.push([x, between(rand, 0.02, 0.06 + edge * 0.12) * h])
    }
    return { stars, peaks }
  },
  back(ctx, w, h, s) {
    const horizon = h * HORIZON
    fillSky(ctx, w, horizon, [
      [0, '#0b0720'],
      [0.55, '#28104d'],
      [1, '#5c1a6b']
    ])
    ctx.fillStyle = vertical(ctx, horizon, h, [
      [0, '#1b0a33'],
      [1, '#0d0619']
    ])
    ctx.fillRect(0, horizon, w, h - horizon)
    // Striped retro sun, sinking behind the mountains.
    const sunR = h * 0.17
    const sunY = horizon - sunR * 0.35
    glow(ctx, w / 2, sunY, sunR * 2.4, 'rgba(255,90,170,0.45)')
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, w, horizon)
    ctx.clip()
    ctx.fillStyle = vertical(ctx, sunY - sunR, sunY + sunR, [
      [0, '#ffe66d'],
      [0.55, '#ff8a5c'],
      [1, '#ff3fa4']
    ])
    ctx.beginPath()
    ctx.arc(w / 2, sunY, sunR, 0, TAU)
    ctx.fill()
    // Keep the bands inside the disc so they don't scar the glow around it.
    ctx.clip()
    ctx.globalCompositeOperation = 'destination-out'
    // Bands start above the mountains and thicken toward the horizon.
    for (let i = 0; i < 6; i++) {
      const y = sunY - sunR * (0.3 - i * 0.16)
      ctx.fillRect(w / 2 - sunR, y, sunR * 2, 2 + i * 1.6)
    }
    ctx.restore()
    // The cut-out stripes show the sky again: repaint it behind the sun.
    ctx.save()
    ctx.globalCompositeOperation = 'destination-over'
    fillSky(ctx, w, horizon, [
      [0, '#0b0720'],
      [0.55, '#28104d'],
      [1, '#5c1a6b']
    ])
    ctx.restore()
    ctx.beginPath()
    ctx.moveTo(-20, horizon)
    for (const [x, peak] of s.peaks) ctx.lineTo(x, horizon - peak)
    ctx.lineTo(w + 40, horizon)
    ctx.closePath()
    ctx.fillStyle = '#170a2e'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,111,216,0.7)'
    ctx.lineWidth = 1.2
    ctx.stroke()
  },
  frame(ctx, w, h, s, t) {
    for (const star of s.stars) {
      ctx.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * star.speed + star.phase))
      ctx.fillStyle = '#f3e9ff'
      ctx.beginPath()
      ctx.arc(star.x, star.y, star.r, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    // The floor grid rolls toward the viewer.
    const horizon = h * HORIZON
    const depth = h - horizon
    const rows = 14
    const scroll = (t * 0.35) % 1
    for (const [width, color] of [
      [4, 'rgba(255,79,216,0.18)'],
      [1.2, 'rgba(255,140,230,0.85)']
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      for (let i = 0; i < rows; i++) {
        const p = (i + scroll) / rows
        const y = horizon + depth * p * p * p
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
      }
      const spread = w / 7
      for (let k = -14; k <= 14; k++) {
        ctx.moveTo(w / 2 + k * spread * 0.06, horizon)
        ctx.lineTo(w / 2 + k * spread, h)
      }
      ctx.stroke()
    }
  },
  front(ctx, w, h) {
    // Haze at the horizon hides where the grid lines crowd together.
    const horizon = h * HORIZON
    ctx.fillStyle = vertical(ctx, horizon, horizon + h * 0.12, [
      [0, 'rgba(92,26,107,0.95)'],
      [1, 'rgba(27,10,51,0)']
    ])
    ctx.fillRect(0, horizon, w, h * 0.12)
  }
})

interface Jelly {
  x: number
  y: number
  size: number
  rise: number
  phase: number
  color: string
}

const JELLY_COLORS = ['rgba(143,227,255,', 'rgba(180,140,255,', 'rgba(255,150,210,', 'rgba(140,255,210,']

/** A glowing jellyfish; `pulse` (0–1) squeezes the bell. */
const jellyfish = (ctx: Ctx, jelly: Jelly, pulse: number, t: number): void => {
  const { x, y, size, color } = jelly
  const bellW = size * (1 - 0.14 * pulse)
  const bellH = size * (0.75 + 0.1 * pulse)
  glow(ctx, x, y, size * 2.4, `${color}0.22)`)
  // Tentacles trail below, waving out of step with each other.
  ctx.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    const u = (i / 5 - 0.5) * 1.6
    const startX = x + u * bellW * 0.8
    const sway = Math.sin(t * 1.8 + i + jelly.phase) * size * 0.35
    ctx.strokeStyle = `${color}0.4)`
    ctx.lineWidth = i % 2 ? 1 : 1.6
    ctx.beginPath()
    ctx.moveTo(startX, y)
    ctx.bezierCurveTo(startX + sway, y + size * 0.9, startX - sway, y + size * 1.8, startX + sway * 0.6, y + size * (2.4 + 0.3 * Math.sin(i)))
    ctx.stroke()
  }
  // The bell: a dome with a softly scalloped rim.
  const fill = ctx.createRadialGradient(x, y - bellH * 0.6, 0, x, y - bellH * 0.3, size * 1.2)
  fill.addColorStop(0, `${color}0.75)`)
  fill.addColorStop(1, `${color}0.18)`)
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(x - bellW, y)
  ctx.bezierCurveTo(x - bellW, y - bellH * 1.35, x + bellW, y - bellH * 1.35, x + bellW, y)
  for (let i = 4; i >= 0; i--) {
    const sx = x - bellW + (i / 4) * bellW * 2
    ctx.quadraticCurveTo(sx + bellW * 0.25, y + size * 0.12, sx, y)
  }
  ctx.fill()
}

export const deepSea = defineScene(277, {
  init(w, h, rand) {
    const jellies: Jelly[] = Array.from({ length: 7 }, (_, i) => ({
      x: rand() * w,
      y: rand() * h,
      size: between(rand, 14, 34),
      rise: between(rand, 6, 14),
      phase: rand() * TAU,
      color: JELLY_COLORS[i % JELLY_COLORS.length]
    })).sort((a, b) => a.size - b.size)
    const snow = Array.from({ length: Math.round((w * h) / 9000) }, () => ({
      x: rand() * w,
      y: rand() * h,
      r: between(rand, 0.5, 1.6),
      fall: between(rand, 4, 12),
      phase: rand() * TAU
    }))
    const bubbles = Array.from({ length: 18 }, () => ({
      x: rand() * w,
      y: rand() * h,
      r: between(rand, 1.5, 4),
      rise: between(rand, 20, 45),
      phase: rand() * TAU
    }))
    const rays = Array.from({ length: 6 }, () => ({ x: rand() * w, width: between(rand, 40, 110), phase: rand() * TAU }))
    const kelp = Array.from({ length: 7 }, () => ({
      x: rand() < 0.5 ? between(rand, 0, 0.2) * w : between(rand, 0.8, 1) * w,
      height: between(rand, 0.18, 0.38) * h,
      phase: rand() * TAU
    }))
    return { jellies, snow, bubbles, rays, kelp }
  },
  back(ctx, w, h) {
    fillSky(ctx, w, h, [
      [0, '#16496d'],
      [0.45, '#0a2a45'],
      [1, '#05141f']
    ])
  },
  frame(ctx, w, h, s, t, dt) {
    // Shafts of light from the surface, slowly breathing.
    for (const ray of s.rays) {
      const alpha = 0.05 + 0.03 * Math.sin(t * 0.3 + ray.phase)
      const sway = Math.sin(t * 0.08 + ray.phase) * 30
      ctx.fillStyle = vertical(ctx, 0, h * 0.8, [
        [0, `rgba(160,220,255,${alpha})`],
        [1, 'rgba(160,220,255,0)']
      ])
      ctx.beginPath()
      ctx.moveTo(ray.x + sway, 0)
      ctx.lineTo(ray.x + sway + ray.width, 0)
      ctx.lineTo(ray.x + sway + ray.width * 2.2 - 60, h * 0.8)
      ctx.lineTo(ray.x + sway + ray.width * 0.8 - 60, h * 0.8)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(200,230,245,0.45)'
    for (const flake of s.snow) {
      flake.y = wrap(flake.y + flake.fall * dt, -4, h + 4)
      ctx.beginPath()
      ctx.arc(flake.x + Math.sin(t * 0.4 + flake.phase) * 6, flake.y, flake.r, 0, TAU)
      ctx.fill()
    }
    for (const jelly of s.jellies) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.4 + jelly.phase)
      // Each squeeze pushes it up a little faster.
      jelly.y -= jelly.rise * (0.35 + pulse) * dt
      if (jelly.y < -jelly.size * 3) {
        jelly.y = h + jelly.size * 1.5
        jelly.x = Math.random() * w
      }
      jellyfish(ctx, { ...jelly, x: jelly.x + Math.sin(t * 0.2 + jelly.phase) * 18 }, pulse, t)
    }
    ctx.strokeStyle = 'rgba(200,240,255,0.5)'
    ctx.lineWidth = 1
    for (const bubble of s.bubbles) {
      bubble.y -= bubble.rise * dt
      if (bubble.y < -10) {
        bubble.y = h + 10
        bubble.x = Math.random() * w
      }
      ctx.beginPath()
      ctx.arc(bubble.x + Math.sin(t * 2 + bubble.phase) * 3, bubble.y, bubble.r, 0, TAU)
      ctx.stroke()
    }
  },
  front(ctx, w, h) {
    fillRidge(ctx, w, h, h * 0.94, h * 0.03, [[1.3, 0.4, 0.6], [3.4, 1.9, 0.4]], '#03101a')
  },
  over(ctx, w, h, s, t) {
    ctx.strokeStyle = '#0b3a3a'
    ctx.lineCap = 'round'
    for (const strand of s.kelp) {
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.moveTo(strand.x, h)
      for (let i = 1; i <= 10; i++) {
        const u = i / 10
        const sway = Math.sin(t * 0.7 + strand.phase + u * 2.5) * 14 * u
        ctx.lineTo(strand.x + sway, h - strand.height * u)
      }
      ctx.stroke()
    }
  }
})
