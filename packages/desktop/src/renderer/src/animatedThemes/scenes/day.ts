import {
  TAU,
  between,
  cloud,
  defineScene,
  fillRidge,
  fillSky,
  glow,
  ridgeY,
  wrap,
  type Ctx,
  type Wave
} from '../paint'

interface Drifter {
  x: number
  y: number
  scale: number
  speed: number
}

const driftClouds = (ctx: Ctx, w: number, clouds: Drifter[], dt: number, light: string, shade: string): void => {
  for (const c of clouds) {
    c.x = wrap(c.x + c.speed * dt, -160, w + 160)
    cloud(ctx, c.x, c.y, c.scale, light, shade)
  }
}

const FRONT_HILL: readonly Wave[] = [
  [0.9, 0.3, 0.7],
  [2.3, 1.8, 0.3]
]

export const meadow = defineScene(101, {
  init(w, h, rand) {
    const clouds: Drifter[] = Array.from({ length: 5 }, () => ({
      x: rand() * w,
      y: between(rand, 0.08, 0.35) * h,
      scale: between(rand, 0.7, 1.3),
      speed: between(rand, 4, 9)
    }))
    // Grass on the nearest hill: denser and taller toward the bottom edge.
    const blades = Array.from({ length: Math.round(w / 2.2) }, () => {
      const x = rand() * w
      return {
        x,
        base: ridgeY(x, w, h * 0.84, h * 0.04, FRONT_HILL) + between(rand, 2, h * 0.16),
        length: between(rand, 14, 34),
        lean: between(rand, -0.25, 0.25),
        shade: Math.floor(between(rand, 0, 4))
      }
    }).sort((a, b) => a.base - b.base)
    const flowers = Array.from({ length: 26 }, () => {
      const x = rand() * w
      return {
        x,
        y: ridgeY(x, w, h * 0.84, h * 0.04, FRONT_HILL) + between(rand, 10, h * 0.14),
        color: ['#fff6d8', '#ffd1e0', '#fce38a'][Math.floor(rand() * 3)]
      }
    })
    return { clouds, blades, flowers, treeX: w * 0.18 }
  },
  back(ctx, w, h, s) {
    fillSky(ctx, w, h, [
      [0, '#8ccbe9'],
      [0.55, '#cfe9f3'],
      [1, '#f3f6ea']
    ])
    glow(ctx, w - 70, h * 0.1, 180, 'rgba(255,250,220,0.85)')
    fillRidge(ctx, w, h, h * 0.62, h * 0.05, [[1.4, 2.1, 0.6], [3.2, 0.3, 0.4]], '#a9cfb3')
    fillRidge(ctx, w, h, h * 0.72, h * 0.06, [[1.1, 0.9, 0.7], [2.8, 2.4, 0.3]], '#86ba74')
    // A lone round tree on the middle hill.
    const ground = ridgeY(s.treeX, w, h * 0.72, h * 0.06, [[1.1, 0.9, 0.7], [2.8, 2.4, 0.3]])
    ctx.fillStyle = '#5a4632'
    ctx.fillRect(s.treeX - 4, ground - 46, 8, 48)
  },
  frame(ctx, w, h, s, t, dt) {
    driftClouds(ctx, w, s.clouds, dt, '#ffffff', '#dbe8f1')
    const ground = ridgeY(s.treeX, w, h * 0.72, h * 0.06, [[1.1, 0.9, 0.7], [2.8, 2.4, 0.3]])
    const sway = Math.sin(t * 0.8) * 2
    ctx.fillStyle = '#4f8f4a'
    for (const [dx, dy, r] of [[-14, -58, 22], [12, -62, 24], [0, -78, 26]] as const) {
      ctx.beginPath()
      ctx.arc(s.treeX + dx + sway, ground + dy, r, 0, TAU)
      ctx.fill()
    }
  },
  front(ctx, w, h) {
    fillRidge(ctx, w, h, h * 0.84, h * 0.04, FRONT_HILL, '#6aa85a')
  },
  over(ctx, w, h, s, t) {
    const greens = ['#4f9446', '#5fa652', '#78b866', '#3f7f3b']
    ctx.lineCap = 'round'
    ctx.lineWidth = 2
    for (const blade of s.blades) {
      // A slow gust rolls across the field on top of each blade's own sway.
      const gust = Math.sin(t * 0.9 - blade.x * 0.006) * 0.35
      const bend = blade.lean + gust + Math.sin(t * 2.2 + blade.x * 0.05) * 0.08
      ctx.strokeStyle = greens[blade.shade]
      ctx.beginPath()
      ctx.moveTo(blade.x, blade.base)
      ctx.quadraticCurveTo(
        blade.x + bend * blade.length * 0.3,
        blade.base - blade.length * 0.6,
        blade.x + bend * blade.length,
        blade.base - blade.length
      )
      ctx.stroke()
    }
    for (const flower of s.flowers) {
      const sway = Math.sin(t * 0.9 - flower.x * 0.006) * 4
      ctx.fillStyle = flower.color
      ctx.beginPath()
      ctx.arc(flower.x + sway, flower.y - 14, 3, 0, TAU)
      ctx.fill()
    }
  }
})

export const seaside = defineScene(131, {
  init(w, h, rand) {
    const sparkles = Array.from({ length: 70 }, () => ({
      x: rand() * w,
      y: between(rand, 0.6, 0.98) * h,
      phase: rand() * TAU
    }))
    const gulls = Array.from({ length: 3 }, () => ({ x: rand() * w, y: between(rand, 0.15, 0.4) * h, speed: between(rand, 14, 24) }))
    return { sparkles, gulls, boatX: w * 0.2 }
  },
  back(ctx, w, h) {
    fillSky(ctx, w, h, [
      [0, '#9fcbe0'],
      [0.4, '#d9ebf0'],
      [0.58, '#f8d9c2'],
      [0.6, '#7fbccc'],
      [1, '#2d7f98']
    ])
    glow(ctx, w - 90, h * 0.58, h * 0.3, 'rgba(255,230,190,0.8)')
    ctx.fillStyle = '#fff1d6'
    ctx.beginPath()
    ctx.arc(w - 90, h * 0.6, h * 0.05, Math.PI, TAU)
    ctx.fill()
    cloud(ctx, w * 0.3, h * 0.2, 0.9, '#ffffff', '#e8eef2')
    cloud(ctx, w * 0.62, h * 0.12, 0.6, '#ffffff', '#e8eef2')
  },
  frame(ctx, w, h, s, t, dt) {
    // Wave bands: each a sine strip moving at its own pace, lighter crest on top.
    const bands: ReadonlyArray<[number, string, number, number]> = [
      [0.64, '#6fb2c4', 0.4, 4],
      [0.72, '#4f9db3', -0.55, 6],
      [0.82, '#3a8aa3', 0.7, 8],
      [0.92, '#2c7a93', -0.9, 10]
    ]
    for (const [base, color, speed, amp] of bands) {
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let x = 0; x <= w + 10; x += 10) {
        ctx.lineTo(x, h * base + Math.sin(x * 0.012 + t * speed) * amp + Math.sin(x * 0.031 - t * speed * 0.7) * amp * 0.4)
      }
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
    // Sun glitter on the water.
    ctx.fillStyle = '#fff8e8'
    for (const sparkle of s.sparkles) {
      ctx.globalAlpha = Math.max(0, Math.sin(t * 2 + sparkle.phase)) * 0.8
      ctx.fillRect(sparkle.x, sparkle.y, 6, 1.5)
    }
    ctx.globalAlpha = 1
    // A little sailboat bobbing along the horizon.
    s.boatX = wrap(s.boatX + 6 * dt, -40, w + 40)
    const bob = Math.sin(t * 1.2) * 2
    const y = h * 0.64 + bob
    ctx.fillStyle = '#5b4636'
    ctx.beginPath()
    ctx.moveTo(s.boatX - 16, y)
    ctx.lineTo(s.boatX + 16, y)
    ctx.lineTo(s.boatX + 10, y + 6)
    ctx.lineTo(s.boatX - 10, y + 6)
    ctx.fill()
    ctx.fillStyle = '#fffaf0'
    ctx.beginPath()
    ctx.moveTo(s.boatX, y - 30)
    ctx.lineTo(s.boatX, y - 2)
    ctx.lineTo(s.boatX + 15, y - 4)
    ctx.fill()
    ctx.strokeStyle = 'rgba(60,70,80,0.7)'
    ctx.lineWidth = 1.5
    for (const gull of s.gulls) {
      gull.x = wrap(gull.x + gull.speed * dt, -20, w + 20)
      const flap = Math.sin(t * 5 + gull.x * 0.04) * 3
      ctx.beginPath()
      ctx.moveTo(gull.x - 8, gull.y - flap)
      ctx.quadraticCurveTo(gull.x - 3, gull.y - 3, gull.x, gull.y)
      ctx.quadraticCurveTo(gull.x + 3, gull.y - 3, gull.x + 8, gull.y - flap)
      ctx.stroke()
    }
  }
})

interface Falling {
  x: number
  y: number
  spin: number
  spinSpeed: number
  fall: number
  sway: number
  size: number
  color: string
}

const makeFalling = (rand: () => number, w: number, h: number, count: number, colors: readonly string[]): Falling[] =>
  Array.from({ length: count }, () => ({
    x: rand() * w,
    y: rand() * h,
    spin: rand() * TAU,
    spinSpeed: between(rand, -1.5, 1.5),
    fall: between(rand, 18, 42),
    sway: rand() * TAU,
    size: between(rand, 4, 8),
    color: colors[Math.floor(rand() * colors.length)]
  }))

/** Advance falling petals/leaves and draw each with `shape` at the origin. */
const drawFalling = (
  ctx: Ctx,
  w: number,
  h: number,
  items: Falling[],
  t: number,
  dt: number,
  shape: (ctx: Ctx, size: number) => void
): void => {
  for (const item of items) {
    item.y += item.fall * dt
    item.spin += item.spinSpeed * dt
    if (item.y > h + 12) {
      item.y = -12
      item.x = Math.random() * w
    }
    ctx.save()
    ctx.translate(item.x + Math.sin(t * 0.7 + item.sway) * 30, item.y)
    ctx.rotate(item.spin)
    // Flatten on one axis as it tumbles, so it reads as a thin turning shape.
    ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(item.spin * 1.7)))
    ctx.fillStyle = item.color
    shape(ctx, item.size)
    ctx.restore()
  }
}

const petal = (ctx: Ctx, size: number): void => {
  ctx.beginPath()
  ctx.moveTo(0, -size)
  ctx.quadraticCurveTo(size * 0.9, -size * 0.2, 0, size)
  ctx.quadraticCurveTo(-size * 0.9, -size * 0.2, 0, -size)
  ctx.fill()
}

const leaf = (ctx: Ctx, size: number): void => {
  ctx.beginPath()
  ctx.moveTo(0, -size * 1.3)
  ctx.quadraticCurveTo(size, 0, 0, size * 1.3)
  ctx.quadraticCurveTo(-size, 0, 0, -size * 1.3)
  ctx.fill()
  ctx.strokeStyle = 'rgba(90,40,20,0.35)'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(0, -size * 1.1)
  ctx.lineTo(0, size * 1.1)
  ctx.stroke()
}

export const sakura = defineScene(151, {
  init(w, h, rand) {
    const blossoms = Array.from({ length: 60 }, () => ({
      x: between(rand, 0, w * 0.35),
      y: between(rand, 0, h * 0.28),
      r: between(rand, 10, 24),
      tone: ['#f7c6d6', '#f2b2c7', '#fbd9e4'][Math.floor(rand() * 3)]
    }))
    return {
      blossoms,
      petals: makeFalling(rand, w, h, 70, ['#f8c4d4', '#f4adc3', '#fde0e8'])
    }
  },
  back(ctx, w, h) {
    fillSky(ctx, w, h, [
      [0, '#cfe3f4'],
      [0.6, '#fbe9ef'],
      [1, '#f6d3df']
    ])
    fillRidge(ctx, w, h, h * 0.8, h * 0.05, [[1.2, 1.4, 0.7], [3.1, 0.2, 0.3]], '#e8c5d3')
    fillRidge(ctx, w, h, h * 0.9, h * 0.03, [[0.8, 2.2, 1]], '#d9a9bd')
  },
  frame(ctx, w, h, s, t, dt) {
    drawFalling(ctx, w, h, s.petals, t, dt, petal)
  },
  front(ctx, w, h, s) {
    // A branch reaching in from the top-left corner, heavy with blossom.
    ctx.strokeStyle = '#6b4a4f'
    ctx.lineCap = 'round'
    ctx.lineWidth = 9
    ctx.beginPath()
    ctx.moveTo(-10, h * 0.06)
    ctx.quadraticCurveTo(w * 0.15, h * 0.16, w * 0.32, h * 0.1)
    ctx.stroke()
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(w * 0.12, h * 0.13)
    ctx.quadraticCurveTo(w * 0.17, h * 0.24, w * 0.24, h * 0.26)
    ctx.stroke()
    for (const b of s.blossoms) {
      ctx.fillStyle = b.tone
      ctx.globalAlpha = 0.9
      ctx.beginPath()
      ctx.arc(b.x, b.y, b.r, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
})

export const autumn = defineScene(173, {
  init(w, h, rand) {
    const trees = Array.from({ length: 7 }, () => ({
      x: rand() * w,
      r: between(rand, 26, 46),
      color: ['#d9792f', '#c9572a', '#e7a33e', '#b8452a'][Math.floor(rand() * 4)]
    }))
    return {
      trees,
      leaves: makeFalling(rand, w, h, 48, ['#d9792f', '#c9572a', '#e7a33e', '#a8462a', '#e9b44c'])
    }
  },
  back(ctx, w, h, s) {
    fillSky(ctx, w, h, [
      [0, '#f6e2c4'],
      [0.55, '#f2c992'],
      [1, '#e4a06a']
    ])
    glow(ctx, w * 0.2, h * 0.55, h * 0.4, 'rgba(255,220,160,0.6)')
    fillRidge(ctx, w, h, h * 0.7, h * 0.05, [[1.3, 0.4, 0.6], [3.4, 1.7, 0.4]], '#d39a63')
    const hill: readonly Wave[] = [[1.0, 2.2, 0.7], [2.6, 0.5, 0.3]]
    fillRidge(ctx, w, h, h * 0.8, h * 0.05, hill, '#b8763f')
    for (const tree of s.trees) {
      const ground = ridgeY(tree.x, w, h * 0.8, h * 0.05, hill)
      ctx.fillStyle = '#5a3a24'
      ctx.fillRect(tree.x - 3, ground - tree.r * 1.4, 6, tree.r * 1.4)
      ctx.fillStyle = tree.color
      ctx.beginPath()
      ctx.arc(tree.x, ground - tree.r * 1.6, tree.r, 0, TAU)
      ctx.fill()
    }
    fillRidge(ctx, w, h, h * 0.92, h * 0.02, [[0.7, 1.1, 1]], '#8a5530')
  },
  frame(ctx, w, h, s, t, dt) {
    drawFalling(ctx, w, h, s.leaves, t, dt, leaf)
  }
})
