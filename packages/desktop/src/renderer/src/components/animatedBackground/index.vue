<template>
  <canvas
    v-if="def"
    ref="canvasRef"
    class="animated-background"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { usePreferencesStore } from '@/store/preferences'
import { getAnimatedTheme } from 'common/animatedThemes'
import { SCENES } from '@/animatedThemes/scenes'
import type { Scene } from '@/animatedThemes/paint'

const SCENE_CLASS = 'animated-scene'
const FRAME_MS = 1000 / 30
// The scene sits behind a blurred reading surface, so full retina
// resolution would cost GPU time without any visible gain.
const MAX_PIXEL_RATIO = 1.5
// Still frames are taken a little way into the scene so time-based details
// (lit windows, smoke, drifted clouds) are already in place.
const STILL_TIME = 30

const { theme, animateThemeBackground } = storeToRefs(usePreferencesStore())
const def = computed(() => getAnimatedTheme(theme.value))

const canvasRef = ref<HTMLCanvasElement | null>(null)
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

let scene: Scene | null = null
let ctx: CanvasRenderingContext2D | null = null
let frameId = 0
let started = 0
let last = 0

const shouldAnimate = (): boolean =>
  animateThemeBackground.value !== false && !reducedMotion.matches && !document.hidden

const stop = (): void => {
  cancelAnimationFrame(frameId)
  frameId = 0
}

const tick = (now: number): void => {
  frameId = requestAnimationFrame(tick)
  if (now - last < FRAME_MS) return
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  scene?.render(STILL_TIME + (now - started) / 1000, dt)
}

const play = (): void => {
  stop()
  if (!scene) return
  if (!shouldAnimate()) {
    scene.render(STILL_TIME, 0)
    return
  }
  started = last = performance.now()
  frameId = requestAnimationFrame(tick)
}

const resize = (): void => {
  const canvas = canvasRef.value
  if (!canvas || !ctx || !scene) return
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
  const w = window.innerWidth
  const h = window.innerHeight
  canvas.width = Math.round(w * ratio)
  canvas.height = Math.round(h * ratio)
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  scene.resize(w, h, ratio)
  if (!frameId) scene.render(STILL_TIME, 0)
}

const teardown = (): void => {
  stop()
  scene = null
  ctx = null
  document.body.classList.remove(SCENE_CLASS)
}

watch(
  def,
  async (next) => {
    teardown()
    if (!next) return
    await nextTick()
    const canvas = canvasRef.value
    ctx = canvas?.getContext('2d') ?? null
    if (!ctx) return
    scene = SCENES[next.scene](ctx)
    document.body.classList.add(SCENE_CLASS)
    resize()
    play()
  },
  { immediate: true }
)

watch(animateThemeBackground, play)

const onVisibility = (): void => play()
window.addEventListener('resize', resize)
document.addEventListener('visibilitychange', onVisibility)
reducedMotion.addEventListener('change', play)

onBeforeUnmount(() => {
  teardown()
  window.removeEventListener('resize', resize)
  document.removeEventListener('visibilitychange', onVisibility)
  reducedMotion.removeEventListener('change', play)
})
</script>

<style scoped>
.animated-background {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  z-index: -1;
  pointer-events: none;
  display: block;
}
</style>
