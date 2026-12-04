<template>
  <Teleport to="body">
    <Transition name="theme-hover-preview">
      <div
        v-if="colors && position"
        class="theme-hover-preview"
        :class="{ animated: !!scene }"
        :style="{ ...vars, left: `${position.left}px`, top: `${position.top}px` }"
        data-testid="theme-hover-preview"
        aria-hidden="true"
      >
        <canvas
          v-if="scene"
          ref="canvasRef"
          class="scene"
        />
        <div class="title-bar">
          <span class="tab">
            <span class="bar" />
          </span>
        </div>
        <div class="body">
          <div class="side-bar">
            <span
              v-for="n of 5"
              :key="n"
              class="file"
              :class="{ active: n === 2 }"
            >
              <span class="bar" />
            </span>
          </div>
          <div class="editor">
            <div class="surface">
              <div class="heading">
                {{ label }}
              </div>
              <div class="line">
                <span
                  class="bar text"
                  style="width: 34%"
                />
                <span
                  class="bar link"
                  style="width: 18%"
                />
                <span
                  class="bar text"
                  style="width: 30%"
                />
              </div>
              <div class="line">
                <span
                  class="bar text"
                  style="width: 20%"
                />
                <span class="mark">
                  <span class="bar text" />
                </span>
                <span
                  class="bar muted"
                  style="width: 26%"
                />
              </div>
              <div class="line task">
                <span class="check" />
                <span
                  class="bar text"
                  style="width: 46%"
                />
              </div>
              <div class="code">
                <div class="line">
                  <span
                    class="bar accent"
                    style="width: 16%"
                  />
                  <span
                    class="bar code-text"
                    style="width: 38%"
                  />
                </div>
                <div class="line">
                  <span
                    class="bar code-text"
                    style="width: 22%"
                  />
                  <span
                    class="bar heading-bar"
                    style="width: 14%"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { usePreferencesStore } from '@/store/preferences'
import { getAnimatedTheme } from 'common/animatedThemes'
import { SCENES } from '@/animatedThemes/scenes'
import type { Scene } from '@/animatedThemes/paint'
import { getThemePreviewColors } from './palette'

const props = defineProps<{
  /** The theme being hovered, or null when nothing is. */
  themeId: string | null
  /** The hovered card's box, in viewport coordinates. */
  anchor: DOMRect | null
  label: string
}>()

const WIDTH = 248
const HEIGHT = 156
const GAP = 8
const MARGIN = 8
// Scenes are laid out for a whole window. Painting one at twice the preview's
// size and scaling it down keeps fish, balloons and stars in proportion.
const SCENE_SCALE = 2
const FRAME_MS = 1000 / 30
// Same still moment the editor background uses when motion is off.
const STILL_TIME = 30

const { animateThemeBackground } = storeToRefs(usePreferencesStore())

const colors = computed(() => (props.themeId ? getThemePreviewColors(props.themeId) : undefined))
const scene = computed(() => getAnimatedTheme(props.themeId ?? undefined)?.scene)

const rgba = (hex: string, alpha: number): string => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

const vars = computed((): Record<string, string> => {
  const c = colors.value
  if (!c) return {}
  const animated = c.surfaceAlpha !== undefined
  return {
    '--pv-bg': animated ? rgba(c.background, c.surfaceAlpha ?? 1) : c.background,
    '--pv-window': c.scene ?? c.background,
    '--pv-side': animated ? rgba(c.background, 0.55) : c.sidebar,
    '--pv-text': c.text,
    '--pv-muted': c.muted,
    '--pv-heading': c.heading,
    '--pv-accent': c.accent,
    '--pv-on-accent': c.onAccent,
    '--pv-link': c.link,
    '--pv-code-bg': c.codeBackground,
    '--pv-code': c.code,
    '--pv-highlight': c.highlight,
    '--pv-border': c.border
  }
})

/** Below the card when there's room, otherwise above; always inside the window. */
const position = computed<{ left: number; top: number } | null>(() => {
  const box = props.anchor
  if (!box) return null
  const left = Math.min(
    Math.max(MARGIN, box.left + box.width / 2 - WIDTH / 2),
    window.innerWidth - WIDTH - MARGIN
  )
  const below = box.bottom + GAP
  const top =
    below + HEIGHT + MARGIN <= window.innerHeight ? below : Math.max(MARGIN, box.top - GAP - HEIGHT)
  return { left, top }
})

const canvasRef = ref<HTMLCanvasElement | null>(null)
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
let painter: Scene | null = null
let frameId = 0
let started = 0
let last = 0

const stop = (): void => {
  cancelAnimationFrame(frameId)
  frameId = 0
  painter = null
}

const tick = (now: number): void => {
  frameId = requestAnimationFrame(tick)
  if (now - last < FRAME_MS) return
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  painter?.render(STILL_TIME + (now - started) / 1000, dt)
}

watch(
  scene,
  async (id) => {
    stop()
    if (!id) return
    await nextTick()
    const canvas = canvasRef.value
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(WIDTH * ratio)
    canvas.height = Math.round(HEIGHT * ratio)
    const scale = ratio / SCENE_SCALE
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    painter = SCENES[id](ctx)
    painter.resize(WIDTH * SCENE_SCALE, HEIGHT * SCENE_SCALE, scale)
    painter.render(STILL_TIME, 0)
    if (animateThemeBackground.value !== false && !reducedMotion.matches) {
      started = last = performance.now()
      frameId = requestAnimationFrame(tick)
    }
  },
  { flush: 'post' }
)

onBeforeUnmount(stop)
</script>

<style>
.theme-hover-preview {
  position: fixed;
  z-index: 3000;
  width: 248px;
  height: 156px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 8px;
  background: var(--pv-window);
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.12),
    0 14px 36px -10px rgba(0, 0, 0, 0.55);
  pointer-events: none;
  font-family: inherit;

  & .scene {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  & .title-bar,
  & .body {
    position: relative;
  }
  & .title-bar {
    height: 16px;
    flex: none;
    display: flex;
    align-items: flex-end;
    padding-left: 64px;
    background: var(--pv-side);
    border-bottom: 1px solid var(--pv-border);
  }
  & .tab {
    width: 62px;
    height: 12px;
    display: flex;
    align-items: center;
    padding: 0 8px;
    box-sizing: border-box;
    border-radius: 4px 4px 0 0;
    background: var(--pv-bg);
    box-shadow: inset 0 2px 0 var(--pv-accent);
    & .bar {
      width: 70%;
      background: var(--pv-text);
      opacity: 0.6;
    }
  }
  & .body {
    flex: 1;
    display: flex;
    min-height: 0;
  }
  & .side-bar {
    width: 56px;
    flex: none;
    padding: 8px 6px;
    box-sizing: border-box;
    background: var(--pv-side);
    border-right: 1px solid var(--pv-border);
    & .file {
      display: block;
      padding: 3px 4px;
      border-radius: 3px;
      & .bar {
        width: 80%;
        background: var(--pv-muted);
      }
      &.active {
        background: color-mix(in srgb, var(--pv-accent) 18%, transparent);
        & .bar {
          background: var(--pv-accent);
        }
      }
    }
  }
  & .editor {
    flex: 1;
    min-width: 0;
    background: var(--pv-bg);
  }
  &.animated .editor {
    padding: 6px 8px;
    background: transparent;
  }
  & .surface {
    height: 100%;
    padding: 8px 10px;
    box-sizing: border-box;
    border-radius: 5px;
    background: var(--pv-bg);
  }
  & .heading {
    margin-bottom: 6px;
    font-size: 11px;
    font-weight: 700;
    line-height: 1.2;
    color: var(--pv-heading);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  & .line {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 9px;
    margin-bottom: 4px;
  }
  & .bar {
    display: inline-block;
    height: 4px;
    border-radius: 2px;
  }
  & .bar.text {
    background: var(--pv-text);
    opacity: 0.75;
  }
  & .bar.muted {
    background: var(--pv-muted);
  }
  & .bar.link {
    background: var(--pv-link);
  }
  & .bar.accent {
    background: var(--pv-accent);
  }
  & .bar.heading-bar {
    background: var(--pv-heading);
  }
  & .bar.code-text {
    background: var(--pv-code);
    opacity: 0.7;
  }
  & .mark {
    display: inline-flex;
    align-items: center;
    width: 24%;
    height: 8px;
    padding: 0 2px;
    border-radius: 2px;
    box-sizing: border-box;
    background: var(--pv-highlight);
    & .bar {
      width: 100%;
    }
  }
  & .check {
    position: relative;
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: var(--pv-accent);
    &::after {
      content: '';
      position: absolute;
      left: 2.5px;
      top: 0.5px;
      width: 2px;
      height: 4.5px;
      border: solid var(--pv-on-accent);
      border-width: 0 1.5px 1.5px 0;
      transform: rotate(45deg);
    }
  }
  & .code {
    margin-top: 6px;
    padding: 5px 6px 1px;
    border-radius: 4px;
    background: var(--pv-code-bg);
    & .line {
      margin-bottom: 4px;
    }
  }
}

.theme-hover-preview-enter-active,
.theme-hover-preview-leave-active {
  transition:
    opacity 0.12s ease,
    transform 0.12s ease;
}
.theme-hover-preview-enter-from,
.theme-hover-preview-leave-to {
  opacity: 0;
  transform: translateY(4px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .theme-hover-preview-enter-active,
  .theme-hover-preview-leave-active {
    transition: opacity 0.12s ease;
  }
  .theme-hover-preview-enter-from,
  .theme-hover-preview-leave-to {
    transform: none;
  }
}
</style>
