import { TAU, between, defineScene, fillSky, glow, wrap, type Ctx } from '../paint'

/** A potted plant silhouette standing on y = `floor`. */
const plant = (ctx: Ctx, x: number, floor: number, s: number, pot: string, leafColor: string, sway = 0): void => {
  ctx.fillStyle = leafColor
  const leaves: ReadonlyArray<[number, number]> = [
    [-0.9, 1.0],
    [-0.45, 1.25],
    [0, 1.4],
    [0.45, 1.2],
    [0.9, 0.95]
  ]
  for (const [angle, length] of leaves) {
    ctx.save()
    ctx.translate(x, floor - 34 * s)
    ctx.rotate(angle + sway)
    ctx.beginPath()
    ctx.ellipse(0, -length * 26 * s, 9 * s, length * 26 * s, 0, 0, TAU)
    ctx.fill()
    ctx.restore()
  }
  ctx.fillStyle = pot
  ctx.beginPath()
  ctx.moveTo(x - 20 * s, floor - 36 * s)
  ctx.lineTo(x + 20 * s, floor - 36 * s)
  ctx.lineTo(x + 15 * s, floor)
  ctx.lineTo(x - 15 * s, floor)
  ctx.fill()
}

/** A loafing cat seen from the side; `breath` (0–1) gently lifts its back. */
const cat = (ctx: Ctx, x: number, floor: number, s: number, color: string, breath: number, tail: number): void => {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, floor - 18 * s, 42 * s, (18 + breath * 1.5) * s, 0, Math.PI, TAU)
  ctx.lineTo(x + 42 * s, floor)
  ctx.lineTo(x - 42 * s, floor)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x + 38 * s, floor - 22 * s, 15 * s, 0, TAU)
  ctx.fill()
  for (const dx of [30, 44]) {
    ctx.beginPath()
    ctx.moveTo(x + (dx - 6) * s, floor - 32 * s)
    ctx.lineTo(x + dx * s, floor - 46 * s)
    ctx.lineTo(x + (dx + 6) * s, floor - 33 * s)
    ctx.fill()
  }
  ctx.strokeStyle = color
  ctx.lineWidth = 7 * s
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x - 38 * s, floor - 6 * s)
  ctx.quadraticCurveTo(x - 66 * s, floor - 10 * s, x - 62 * s, floor - (30 + tail * 10) * s)
  ctx.stroke()
}

interface Drop {
  x: number
  y: number
  r: number
  speed: number
}

export const rain = defineScene(211, {
  init(w, h, rand) {
    const bokeh = Array.from({ length: 34 }, () => ({
      x: rand() * w,
      y: between(rand, 0.35, 0.95) * h,
      r: between(rand, 14, 42),
      color: ['rgba(255,190,110,', 'rgba(255,140,120,', 'rgba(140,190,255,', 'rgba(255,230,170,'][Math.floor(rand() * 4)],
      phase: rand() * TAU
    }))
    const streaks = Array.from({ length: Math.round(w / 6) }, () => ({
      x: rand() * w,
      y: rand() * h,
      length: between(rand, 10, 26),
      speed: between(rand, 420, 720)
    }))
    const drops: Drop[] = Array.from({ length: 40 }, () => ({
      x: rand() * w,
      y: rand() * h,
      r: between(rand, 1.5, 4),
      speed: between(rand, 6, 30)
    }))
    return { bokeh, streaks, drops }
  },
  back(ctx, w, h) {
    fillSky(ctx, w, h, [
      [0, '#1d2433'],
      [0.6, '#232a3a'],
      [1, '#2e2a33']
    ])
  },
  frame(ctx, w, h, s, t, dt) {
    // Blurry city lights beyond the glass, softly breathing.
    for (const light of s.bokeh) {
      const alpha = 0.16 + 0.08 * Math.sin(t * 0.6 + light.phase)
      glow(ctx, light.x, light.y, light.r, `${light.color}${alpha})`)
    }
    ctx.strokeStyle = 'rgba(190,205,230,0.28)'
    ctx.lineWidth = 1
    for (const streak of s.streaks) {
      streak.y += streak.speed * dt
      if (streak.y > h) {
        streak.y = -streak.length
        streak.x = Math.random() * w
      }
      ctx.beginPath()
      ctx.moveTo(streak.x, streak.y)
      ctx.lineTo(streak.x - 2, streak.y + streak.length)
      ctx.stroke()
    }
    // Drops on the pane, sliding down slowly and leaving a faint trail.
    for (const drop of s.drops) {
      drop.y += drop.speed * dt * (0.5 + 0.5 * Math.sin(t + drop.x))
      if (drop.y > h + 6) {
        drop.y = -6
        drop.x = Math.random() * w
      }
      ctx.strokeStyle = 'rgba(200,215,235,0.12)'
      ctx.lineWidth = drop.r * 0.8
      ctx.beginPath()
      ctx.moveTo(drop.x, drop.y - 30)
      ctx.lineTo(drop.x, drop.y)
      ctx.stroke()
      ctx.fillStyle = 'rgba(220,230,245,0.45)'
      ctx.beginPath()
      ctx.arc(drop.x, drop.y, drop.r, 0, TAU)
      ctx.fill()
    }
  },
  front(ctx, w, h) {
    // Window frame and sill, with a plant keeping watch.
    ctx.fillStyle = '#16131a'
    ctx.fillRect(0, h * 0.94, w, h * 0.06)
    ctx.fillRect(w * 0.5 - 6, 0, 12, h)
    ctx.fillRect(0, h * 0.47, w, 10)
    plant(ctx, w - 60, h * 0.94, 1.2, '#2a1f1c', '#1b2a20')
  },
  over(ctx, w, h, s, t) {
    const flicker = 0.9 + 0.1 * Math.sin(t * 2.3) * Math.sin(t * 1.3)
    glow(ctx, w * 0.22, h * 0.9, h * 0.45, 'rgba(255,180,100,0.35)', flicker)
  }
})

interface Wisp {
  age: number
  offset: number
}

export const teaLamp = defineScene(233, {
  init(w, h, rand) {
    const stars = Array.from({ length: 30 }, () => ({
      x: between(rand, 0.18, 0.31) * w,
      y: between(rand, 0.1, 0.5) * h,
      phase: rand() * TAU
    }))
    const wisps: Wisp[] = Array.from({ length: 6 }, (_, i) => ({ age: i * 1.2, offset: rand() * TAU }))
    return { stars, wisps, mugX: w - 118 }
  },
  back(ctx, w, h) {
    // Warm wood-paneled wall.
    fillSky(ctx, w, h, [
      [0, '#3a271c'],
      [0.7, '#2a1c15'],
      [1, '#1f150f']
    ])
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'
    ctx.lineWidth = 2
    for (let x = 0; x < w; x += 48) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h * 0.8)
      ctx.stroke()
    }
    // Night window on the left.
    ctx.fillStyle = '#1b2846'
    ctx.fillRect(w * 0.17, h * 0.08, w * 0.15, h * 0.45)
    ctx.fillStyle = '#4a3122'
    ctx.fillRect(w * 0.17, h * 0.3, w * 0.15, 6)
    ctx.fillRect(w * 0.245 - 3, h * 0.08, 6, h * 0.45)
    ctx.strokeStyle = '#4a3122'
    ctx.lineWidth = 10
    ctx.strokeRect(w * 0.17, h * 0.08, w * 0.15, h * 0.45)
    // Shelf / desk line.
    ctx.fillStyle = '#4a2f1f'
    ctx.fillRect(0, h * 0.8, w, h * 0.2)
    ctx.fillStyle = '#5a3a26'
    ctx.fillRect(0, h * 0.8, w, 8)
    // A woven rug edge peeking in along the bottom.
    for (let x = 0; x < w; x += 30) {
      ctx.fillStyle = x % 60 === 0 ? '#8a3f2a' : '#a8683a'
      ctx.fillRect(x, h * 0.95, 30, h * 0.05)
    }
  },
  frame(ctx, w, h, s, t) {
    ctx.fillStyle = '#fff1c9'
    for (const star of s.stars) {
      ctx.globalAlpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.3 + star.phase))
      ctx.fillRect(star.x, star.y, 1.6, 1.6)
    }
    ctx.globalAlpha = 1
    const flicker = 0.88 + 0.12 * Math.sin(t * 2.7) * Math.sin(t * 1.1)
    glow(ctx, w - 60, h * 0.45, h * 0.6, 'rgba(255,176,96,0.32)', flicker)
  },
  front(ctx, w, h, s) {
    // Lamp: base, stem and a fabric shade.
    const lampX = w - 60
    ctx.fillStyle = '#20140e'
    ctx.fillRect(lampX - 3, h * 0.4, 6, h * 0.4)
    ctx.fillRect(lampX - 22, h * 0.8 - 8, 44, 8)
    ctx.fillStyle = '#e8a560'
    ctx.beginPath()
    ctx.moveTo(lampX - 30, h * 0.4)
    ctx.lineTo(lampX + 30, h * 0.4)
    ctx.lineTo(lampX + 18, h * 0.32)
    ctx.lineTo(lampX - 18, h * 0.32)
    ctx.fill()
    // Mug with a handle.
    const mugTop = h * 0.8 - 40
    ctx.fillStyle = '#c9b8a6'
    ctx.fillRect(s.mugX - 20, mugTop, 40, 40)
    ctx.strokeStyle = '#c9b8a6'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(s.mugX + 22, mugTop + 18, 9, -Math.PI / 2, Math.PI / 2)
    ctx.stroke()
    plant(ctx, w * 0.24, h * 0.8, 1, '#7a4a2c', '#2f4a2a')
  },
  over(ctx, w, h, s, t, dt) {
    // Steam: wavy strokes that rise, drift and fade.
    const mugTop = h * 0.8 - 40
    ctx.lineCap = 'round'
    for (const wisp of s.wisps) {
      wisp.age = (wisp.age + dt) % 7
      const k = wisp.age / 7
      ctx.strokeStyle = `rgba(255,240,225,${0.3 * (1 - k)})`
      ctx.lineWidth = 3 + k * 4
      ctx.beginPath()
      for (let i = 0; i <= 10; i++) {
        const y = mugTop - 6 - k * 60 - i * 6
        const x = s.mugX + Math.sin(i * 0.6 + t * 1.5 + wisp.offset) * (4 + i * 1.2)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    // The cat on the windowsill, tail flicking now and then.
    const tail = Math.max(0, Math.sin(t * 0.7)) ** 3
    cat(ctx, w * 0.25, h * 0.53, 0.8, '#120c09', 0.5 + 0.5 * Math.sin(t * 1.4), tail)
  }
})

interface Mote {
  x: number
  y: number
  phase: number
  speed: number
}

export const sunbeam = defineScene(257, {
  init(w, h, rand) {
    const motes: Mote[] = Array.from({ length: 90 }, () => ({
      x: rand() * w,
      y: rand() * h,
      phase: rand() * TAU,
      speed: between(rand, 4, 12)
    }))
    return { motes }
  },
  back(ctx, w, h) {
    fillSky(ctx, w, h, [
      [0, '#f6e8d2'],
      [0.75, '#efdcc0'],
      [0.76, '#b98b62'],
      [1, '#9c6e4a']
    ])
    // Floorboards.
    ctx.strokeStyle = 'rgba(70,40,20,0.18)'
    ctx.lineWidth = 2
    for (let y = h * 0.8; y < h; y += 18) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    // A round rug for the cat.
    ctx.fillStyle = '#c96f4a'
    ctx.beginPath()
    ctx.ellipse(w * 0.24, h * 0.9, w * 0.09, h * 0.05, 0, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = '#e9b27a'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.ellipse(w * 0.24, h * 0.9, w * 0.065, h * 0.035, 0, 0, TAU)
    ctx.stroke()
  },
  frame(ctx, w, h, s, t, dt) {
    // Diagonal beams from an unseen window at the top right.
    const beams: ReadonlyArray<[number, number]> = [
      [0.55, 0.16],
      [0.78, 0.12]
    ]
    const breathe = 0.85 + 0.15 * Math.sin(t * 0.3)
    for (const [x, width] of beams) {
      const gradient = ctx.createLinearGradient(w * x, 0, w * (x - 0.35), h)
      gradient.addColorStop(0, `rgba(255,236,190,${0.55 * breathe})`)
      gradient.addColorStop(1, 'rgba(255,236,190,0)')
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.moveTo(w * x, 0)
      ctx.lineTo(w * (x + width), 0)
      ctx.lineTo(w * (x + width - 0.4), h)
      ctx.lineTo(w * (x - 0.4), h)
      ctx.fill()
    }
    // Leaf shadows swaying on the wall.
    ctx.fillStyle = 'rgba(90,70,40,0.1)'
    for (let i = 0; i < 9; i++) {
      ctx.save()
      ctx.translate(w * (0.68 + (i % 3) * 0.06), h * (0.1 + Math.floor(i / 3) * 0.08))
      ctx.rotate(0.6 + Math.sin(t * 0.5 + i) * 0.12)
      ctx.beginPath()
      ctx.ellipse(0, 0, 12, 30, 0, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
    ctx.fillStyle = '#fff6dc'
    for (const mote of s.motes) {
      mote.y = wrap(mote.y - mote.speed * dt * 0.3, 0, h)
      const x = mote.x + Math.sin(t * 0.4 + mote.phase) * 20
      ctx.globalAlpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t + mote.phase))
      ctx.beginPath()
      ctx.arc(x, mote.y, 1.4, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  },
  front(ctx, w, h) {
    plant(ctx, w - 55, h * 0.82, 1.6, '#c0784a', '#4f7a43')
    plant(ctx, w - 125, h * 0.82, 1.0, '#8a5a3b', '#6a9a55')
  },
  over(ctx, w, h, s, t) {
    cat(ctx, w * 0.24, h * 0.9, 1.1, '#3b2a22', 0.5 + 0.5 * Math.sin(t * 1.1), 0)
  }
})
