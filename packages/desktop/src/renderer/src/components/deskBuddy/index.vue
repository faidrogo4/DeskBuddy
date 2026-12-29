<template>
  <div
    class="desk-buddy-layer"
    :style="{ '--buddy-color': color }"
  >
    <div
      ref="highlightBox"
      class="desk-buddy-highlight"
    />
    <div
      v-if="present"
      ref="root"
      class="desk-buddy"
      style="transform: translate3d(-200px, -200px, 0)"
      :class="[phase, { held: activity === 'held' }]"
    >
      <div
        ref="shadow"
        class="desk-buddy-shadow"
      />
      <div
        ref="lift"
        class="desk-buddy-lift"
      >
        <div class="desk-buddy-figure">
          <div
            ref="sprite"
            class="desk-buddy-sprite"
            role="img"
            :aria-label="t('deskBuddy.menu.title', { name })"
            @pointerdown="onPointerDown"
            @contextmenu.prevent.stop="onContextMenu"
          >
            <svg
              :viewBox="`0 0 ${species.width} ${species.height}`"
              :width="WIDTH"
              :height="HEIGHT"
              shape-rendering="crispEdges"
              aria-hidden="true"
            >
              <path
                v-for="layer of layers"
                :key="layer.role"
                :d="layer.d"
                :fill="layer.fill"
              />
            </svg>
          </div>
        </div>
        <div
          ref="overhead"
          class="desk-buddy-overhead"
        >
          <svg
            v-if="emoteIcon"
            :key="emote ?? ''"
            class="desk-buddy-emote"
            :viewBox="`0 0 ${emoteIcon.width} ${emoteIcon.height}`"
            :width="emoteIcon.width * 3"
            :height="emoteIcon.height * 3"
            shape-rendering="crispEdges"
            aria-hidden="true"
          >
            <path
              :d="emoteIcon.d"
              :fill="emoteIcon.color"
            />
          </svg>
        </div>
      </div>
      <div
        v-if="speechText"
        ref="speechAnchor"
        class="desk-buddy-speech-anchor"
      >
        <div
          ref="speechBubble"
          :key="speechSeq"
          class="desk-buddy-speech"
          :style="{ maxWidth: `${bubbleWidth}px` }"
          role="status"
        >
          {{ speechText }}
        </div>
      </div>
    </div>

    <customize-panel
      v-if="customizing && present"
      :name="name"
      :color="color"
      :sounds="soundsEnabled"
      :anchor="panelAnchor"
      @rename="(value) => setPreference('deskBuddyName', value)"
      @recolor="(value) => setPreference('deskBuddyColor', value)"
      @sounds="(value) => setPreference('deskBuddySounds', value)"
      @close="customizing = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { normalizeBuddyName } from 'common/deskBuddy'
import { usePreferencesStore, type PreferencesState } from '@/store/preferences'
import { useEditorStore } from '@/store/editor'
import { showBuddyContextMenu } from '@/contextMenu/deskBuddy'
import CustomizePanel from './CustomizePanel.vue'
import { BuddyBrain, type Activity, type Bounds, type Point, type SpeechKind } from './brain'
import {
  DEFAULT_POSE,
  EMOTES,
  headroom,
  normalizeColor,
  paletteFor,
  stamp,
  toPaths,
  type EmoteKind,
  type PixelRole,
  type Pose
} from './sprites'
import { playSound } from './sound'
import { Director } from './director'
import { ScriptedCommentator } from './commentary/scripted'
import type { FileInfo } from './commentary/types'
import { findActiveEditor, readDocument } from './reader'
import { ChecklistWatcher } from './watch'
import { greetWithToday } from './greeting'
import { bubbleMaxWidth, emoteOffset, placeBubble } from './bubble'
import { characterFor, speciesFor } from './characters'
import { pickCharacter } from './pickCharacter'

/** Screen px per sprite pixel. */
const CELL = 4
// Every character fills the same on-screen box, so the buddy's size never
// changes; sharper characters just use smaller sprite pixels.
const WIDTH = 16 * CELL
const HEIGHT = 14 * CELL
/** How long the goodbye wave plays before the buddy poofs away, in ms. */
const FAREWELL_MS = 900
const POOF_MS = 280
const HOME_STORAGE_KEY = 'deskBuddy.home'
const SETTLED_FRAME_MS = 66
/** Extra px between a hat's top and the emote or bubble above it. */
const HAT_GAP = 2
/** The emote icon's distance from the middle of the head, in px. */
const EMOTE_OFFSET = 30

/** Wordings per speech kind: `deskBuddy.speech.<kind>1` … `<kind>N` in the locales. */
const SPEECH_VARIANTS: Record<SpeechKind, number> = {
  hello: 2,
  bye: 2,
  boop: 3,
  giggle: 3,
  laugh: 3,
  mercy: 2,
  phew: 2,
  petted: 3,
  pushed: 2,
  bonk: 2,
  whee: 2,
  putMeDown: 1,
  annoyed: 2,
  dizzy: 2,
  yawn: 2,
  renamed: 1,
  recolored: 1,
  switched: 2
}

const { t } = useI18n()
const preferencesStore = usePreferencesStore()
const {
  deskBuddyVisible,
  deskBuddyName,
  deskBuddyColor,
  deskBuddyCharacter,
  deskBuddyPixelStyle,
  deskBuddySounds: soundsEnabled,
  deskBuddyCommentary: commentaryEnabled,
  preferencesLoaded
} = storeToRefs(preferencesStore)

const name = computed(() => normalizeBuddyName(deskBuddyName.value))
const color = computed(() => normalizeColor(deskBuddyColor.value))
const palette = computed(() => paletteFor(color.value))
const character = computed(() => characterFor(deskBuddyCharacter.value))
const species = computed(() => speciesFor(character.value, deskBuddyPixelStyle.value))

const root = ref<HTMLElement | null>(null)
const shadow = ref<HTMLElement | null>(null)
const lift = ref<HTMLElement | null>(null)
const sprite = ref<HTMLElement | null>(null)
const overhead = ref<HTMLElement | null>(null)
const speechAnchor = ref<HTMLElement | null>(null)
const speechBubble = ref<HTMLElement | null>(null)

/** Whether the buddy is on screen, including while it waves goodbye. */
const present = ref(false)
/** CSS class for the poof in/out animation; '' when settled. */
const phase = ref<'' | 'entering' | 'leaving'>('')
const activity = ref<Activity>('idle')
const pose = shallowRef<Pose>(DEFAULT_POSE)
const emote = ref<EmoteKind | null>(null)
const speechText = ref('')
const speechSeq = ref(0)
const customizing = ref(false)
const panelAnchor = ref<Point>({ x: 0, y: 0 })

const layers = computed(() => {
  const paths = toPaths(species.value.compose(pose.value))
  return (Object.keys(paths) as PixelRole[]).map((role) => ({
    role,
    d: paths[role]!,
    fill: palette.value[role]
  }))
})

const emoteIcon = computed(() => {
  if (!emote.value) return null
  const { rows, color: fill } = EMOTES[emote.value]
  return {
    width: rows[0]!.length,
    height: rows.length,
    d: toPaths(stamp(rows)).body ?? '',
    color: fill
  }
})

const setPreference = (type: keyof PreferencesState, value: unknown): void => {
  preferencesStore.SET_SINGLE_PREFERENCE({ type, value })
}

// ---------------------------------------------------------------------------
// Brain and frame loop
// ---------------------------------------------------------------------------

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

const readBounds = (): Bounds => {
  const titleBar = document.querySelector('.title-bar')
  const top = titleBar ? Math.max(0, titleBar.getBoundingClientRect().bottom) : 0
  return { left: 4, top: top + 4, right: window.innerWidth - 4, bottom: window.innerHeight - 6 }
}

/** The widest the speech bubble may be; narrower in a small window so it still fits. */
const bubbleWidth = ref(bubbleMaxWidth(readBounds()))

/** Where the buddy was last drawn, for placing the bubble; `raise` is how far a hat pokes up, in px. */
let drawn: { x: number; y: number; z: number; raise: number } | null = null

/**
 * Keeps the speech bubble whole inside the window: over the head when it
 * fits, slid in toward the middle near the sides, under the feet when there
 * is no room above. Runs every drawn frame while the buddy talks, and right
 * after a new line renders so it never shows a frame in the wrong place.
 */
const placeSpeech = (): void => {
  const anchor = speechAnchor.value
  const bubble = speechBubble.value
  if (!anchor || !bubble || !drawn) return
  const { x, y, z, raise } = drawn
  const placement = placeBubble({
    x,
    y,
    headTop: y - z - HEIGHT - raise,
    width: bubble.offsetWidth,
    height: bubble.offsetHeight,
    bounds: readBounds()
  })
  anchor.style.transform = `translate(${placement.left - x}px, ${placement.top - y}px)`
  bubble.style.setProperty('--tail-x', `${placement.tailX}px`)
  bubble.classList.toggle('below', placement.below)
}

/** Where the buddy was last put down, in px; stored as fractions of the window size. */
const loadHome = (): Point | undefined => {
  try {
    const saved = JSON.parse(localStorage.getItem(HOME_STORAGE_KEY) ?? 'null') as Point | null
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      return { x: saved.x * window.innerWidth, y: saved.y * window.innerHeight }
    }
  } catch {
    // Storage unavailable or corrupt: start in the default corner.
  }
  return undefined
}

const saveHome = (home: Point): void => {
  try {
    localStorage.setItem(
      HOME_STORAGE_KEY,
      JSON.stringify({ x: home.x / window.innerWidth, y: home.y / window.innerHeight })
    )
  } catch {
    // Not worth bothering the user over; the buddy just starts in the corner next time.
  }
}

let brain: BuddyBrain | null = null
let frameId = 0
let lastPoseKey = ''
/** How far the current frame's hat, if any, pokes up above the grid, in px. */
let lastRaise = 0
let lastSpeechSeq = -1
let lastDrawAt = 0
/** When the buddy last appeared; file changes right after (tabs restoring at launch) pass without comment. */
let shownAt = -Infinity
const ARRIVAL_GRACE_MS = 2500

const poseKey = (value: Pose): string =>
  `${species.value.id}${species.value.width}${value.eyes}${value.lookX}${value.lookY}${value.mouth}${value.arms}${value.armPhase}${value.legs}${value.blush}${value.sweat}${value.antennaPhase}${value.prop}`

const speechLine = (kind: SpeechKind): string => {
  const variant = 1 + Math.floor(Math.random() * SPEECH_VARIANTS[kind])
  return t(`deskBuddy.speech.${kind}${variant}`, { name: name.value })
}

const frame = (now: number): void => {
  frameId = requestAnimationFrame(frame)
  if (!brain || !root.value) return
  brain.tick(now)
  // The buddy is on screen all day; when it's just standing there, ~15 fps
  // of breathing is plenty and lets the renderer idle between frames.
  if (brain.settled && now - lastDrawAt < SETTLED_FRAME_MS) return
  lastDrawAt = now
  const view = brain.view(now)

  root.value.style.transform = `translate3d(${view.x}px, ${view.y}px, 0)`
  lift.value!.style.transform = `translate3d(0, ${-view.z}px, 0)`
  shadow.value!.style.transform = `translate(-50%, -50%) scale(${view.shadowScale})`
  sprite.value!.style.transformOrigin = view.tiltOrigin === 'top' ? '50% 0%' : '50% 100%'
  sprite.value!.style.transform = `rotate(${view.tilt}deg) scale(${view.scaleX * view.facing}, ${view.scaleY})`
  const key = poseKey(view.pose)
  if (key !== lastPoseKey) {
    lastPoseKey = key
    pose.value = view.pose
    // Sharper characters pack more sprite pixels into the same on-screen size.
    const rows = headroom(species.value.compose(view.pose))
    lastRaise = rows ? Math.round((rows * WIDTH) / species.value.width) + HAT_GAP : 0
  }
  drawn = { x: view.x, y: view.y, z: view.z, raise: lastRaise }
  // A hat pokes up into where the emote sits; lift it clear of the hat.
  overhead.value!.style.transform = `translate(0, ${-lastRaise}px)`
  if (emoteIcon.value) {
    const width = emoteIcon.value.width * 3
    overhead.value!.style.setProperty(
      '--emote-x',
      `${emoteOffset(view.x, EMOTE_OFFSET, width, readBounds())}px`
    )
  }

  if (activity.value !== brain.activity) activity.value = brain.activity
  if (emote.value !== view.emote) emote.value = view.emote
  if (!view.speech) {
    speechText.value = ''
  } else if (view.speech.seq !== lastSpeechSeq) {
    lastSpeechSeq = view.speech.seq
    speechSeq.value = view.speech.seq
    speechText.value = view.speech.text ?? (view.speech.kind ? speechLine(view.speech.kind) : '')
  }
  if (speechText.value) placeSpeech()
  drawHighlight(now)

  for (const sound of brain.drainSounds()) {
    if (soundsEnabled.value) playSound(sound)
  }
}

// ---------------------------------------------------------------------------
// Highlight: a glow around whatever the buddy points at, redrawn each frame so
// it follows the element when the document scrolls.
// ---------------------------------------------------------------------------

const highlightBox = ref<HTMLElement | null>(null)
let highlighted: { element: Element; until: number } | null = null

const highlight = (element: Element, ms: number): void => {
  highlighted = { element, until: performance.now() + ms }
}

const drawHighlight = (now: number): void => {
  const box = highlightBox.value
  if (!box) return
  const target = highlighted && now < highlighted.until && highlighted.element.isConnected ? highlighted : null
  if (!target) {
    highlighted = null
    box.classList.remove('on')
    return
  }
  const rect = target.element.getBoundingClientRect()
  const pad = 4
  box.style.transform = `translate(${rect.left - pad}px, ${rect.top - pad}px)`
  box.style.width = `${rect.width + pad * 2}px`
  box.style.height = `${rect.height + pad * 2}px`
  box.classList.add('on')
}

// ---------------------------------------------------------------------------
// Reacting to what the user does in the app
// ---------------------------------------------------------------------------

const editorStore = useEditorStore()
const activeFile = computed<FileInfo | null>(() => {
  const file = editorStore.getPaneFile(editorStore.activePane) ?? editorStore.currentFile
  return file ? { id: file.id, name: file.filename } : null
})

let director: Director | null = null
let checklistWatcher: ChecklistWatcher | null = null

const createDirector = (buddy: BuddyBrain): Director => {
  const created = new Director({
    brain: buddy,
    commentator: new ScriptedCommentator(),
    size: { width: WIDTH, height: HEIGHT },
    bounds: readBounds,
    readActive: () => {
      const editor = findActiveEditor()
      return editor ? readDocument(editor) : null
    },
    highlight,
    enabled: () =>
      present.value && phase.value !== 'leaving' && commentaryEnabled.value && !customizing.value,
    busy: () => buddy.typedWithin(2000, performance.now())
  })
  created.startWith(activeFile.value)
  return created
}

// The tab the greeting switched to, so that switch isn't commented on.
let greetingSwitchedTo: string | null = null

watch(
  () => activeFile.value?.id,
  (id) => {
    checklistWatcher?.fileSwitched()
    const greetingSwitch = id !== undefined && id === greetingSwitchedTo
    greetingSwitchedTo = null
    const arriving = performance.now() - shownAt < ARRIVAL_GRACE_MS
    // The user is already busy in another tab: a greeting would get in the way.
    if (!arriving && !greetingSwitch) cancelGreeting()
    if (!director) return
    if (arriving || greetingSwitch) director.startWith(activeFile.value)
    else director.fileOpened(activeFile.value)
  }
)

const startLoop = (): void => {
  if (!frameId) frameId = requestAnimationFrame(frame)
}

const stopLoop = (): void => {
  cancelAnimationFrame(frameId)
  frameId = 0
}

// ---------------------------------------------------------------------------
// Input. Window-level listeners so the buddy notices a pointer passing by,
// not just one over it; only presses on the sprite itself are captured.
// ---------------------------------------------------------------------------

const onPointerDown = (event: PointerEvent): void => {
  if (event.button !== 0 || !brain) return
  // Keeps the editor's focus and selection and stops text selection while dragging.
  event.preventDefault()
  sprite.value?.setPointerCapture(event.pointerId)
  brain.pointerDown(event.clientX, event.clientY, performance.now())
}

const onWindowPointerMove = (event: PointerEvent): void => {
  if (!brain) return
  if (brain.pressed) brain.pointerDrag(event.clientX, event.clientY, performance.now())
  else brain.pointerMove(event.clientX, event.clientY, performance.now())
}

const onWindowPointerUp = (): void => {
  if (brain?.pressed) brain.pointerUp(performance.now())
}

const onDocumentLeave = (): void => brain?.pointerLeaveWindow(performance.now())
const onKeyDown = (): void => brain?.keyActivity(performance.now())
const onResize = (): void => {
  const bounds = readBounds()
  brain?.setBounds(bounds)
  bubbleWidth.value = bubbleMaxWidth(bounds)
  nextTick(placeSpeech)
}

// A new line has just rendered: place it before it is painted.
watch([speechText, speechSeq], placeSpeech, { flush: 'post' })

const onContextMenu = (event: MouseEvent): void => {
  showBuddyContextMenu(
    event,
    () => {
      if (!brain) return
      panelAnchor.value = { x: brain.x, y: brain.y - brain.z - HEIGHT }
      customizing.value = true
    },
    pickCharacter
  )
}

// ---------------------------------------------------------------------------
// Showing and hiding
// ---------------------------------------------------------------------------

let phaseTimer: ReturnType<typeof setTimeout> | null = null

const clearPhaseTimer = (): void => {
  if (phaseTimer) clearTimeout(phaseTimer)
  phaseTimer = null
}

const show = (greet: boolean): void => {
  clearPhaseTimer()
  if (!brain) {
    brain = new BuddyBrain({
      size: { width: WIDTH, height: HEIGHT },
      bounds: readBounds(),
      start: loadHome(),
      calm: reducedMotion.matches,
      onHomeChange: saveHome,
      kit: species.value.kit
    })
  }
  director ??= createDirector(brain)
  shownAt = performance.now()
  present.value = true
  phase.value = 'entering'
  phaseTimer = setTimeout(() => (phase.value = ''), POOF_MS + 120)
  if (greet) brain.appear(performance.now())
  startLoop()
}

const hide = (): void => {
  clearPhaseTimer()
  customizing.value = false
  if (!present.value || !brain) return
  brain.farewell(performance.now())
  phaseTimer = setTimeout(() => {
    phase.value = 'leaving'
    phaseTimer = setTimeout(() => {
      present.value = false
      phase.value = ''
      stopLoop()
    }, POOF_MS)
  }, FAREWELL_MS)
}

// Settings arrive from the main process after mount. Until then nothing is
// shown, so a buddy the user hid doesn't flash up and wave goodbye at launch.
// At launch, once the restored tabs have settled, the buddy walks through
// what's open today.
const GREETING_DELAY_MS = ARRIVAL_GRACE_MS + 600
let greetingTimer: ReturnType<typeof setTimeout> | null = null

const cancelGreeting = (): void => {
  if (greetingTimer) clearTimeout(greetingTimer)
  greetingTimer = null
}

const greetLater = (): void => {
  greetingTimer = setTimeout(() => {
    greetingTimer = null
    if (!brain) return
    greetWithToday({
      brain,
      size: { width: WIDTH, height: HEIGHT },
      bounds: readBounds,
      highlight,
      enabled: () =>
        present.value && phase.value !== 'leaving' && commentaryEnabled.value && !customizing.value,
      tabs: () => editorStore.tabs.map((tab) => ({ id: tab.id, name: tab.filename, markdown: tab.markdown })),
      activeId: () => activeFile.value?.id ?? null,
      switchTo: (id) => {
        const tab = editorStore.tabs.find((entry) => entry.id === id)
        if (!tab || editorStore.splitView) return false
        greetingSwitchedTo = id
        editorStore.UPDATE_CURRENT_FILE(tab)
        return true
      }
    })
  }, GREETING_DELAY_MS)
}

watch(
  preferencesLoaded,
  (loaded) => {
    if (!loaded || !deskBuddyVisible.value) return
    show(true)
    greetLater()
  },
  { immediate: true }
)

watch(deskBuddyVisible, (visible) => {
  if (!preferencesLoaded.value) return
  if (visible) show(true)
  else hide()
})

// Synchronous so the settings loaded at launch land before the buddy is
// shown and don't count as a rename.
watch(
  name,
  (value, previous) => {
    if (present.value && value !== previous) brain?.celebrate('renamed', performance.now())
  },
  { flush: 'sync' }
)

watch(
  color,
  (value, previous) => {
    if (present.value && value !== previous) brain?.celebrate('recolored', performance.now())
  },
  { flush: 'sync' }
)

watch(
  species,
  (value, previous) => {
    if (value === previous) return
    brain?.setKit(value.kit)
    if (!present.value) return
    brain?.celebrate('switched', performance.now())
    // Poof into the new shape, unless the buddy is already poofing in or out.
    if (phase.value === '') {
      phase.value = 'entering'
      phaseTimer = setTimeout(() => (phase.value = ''), POOF_MS + 120)
    }
  },
  { flush: 'sync' }
)

onMounted(() => {
  window.addEventListener('pointermove', onWindowPointerMove, { capture: true, passive: true })
  window.addEventListener('pointerup', onWindowPointerUp, true)
  window.addEventListener('pointercancel', onWindowPointerUp, true)
  window.addEventListener('blur', onWindowPointerUp)
  window.addEventListener('keydown', onKeyDown, { capture: true, passive: true })
  window.addEventListener('resize', onResize)
  document.documentElement.addEventListener('mouseleave', onDocumentLeave)
  checklistWatcher = new ChecklistWatcher(
    document.querySelector('.editor-middle') ?? document.body,
    () => activeFile.value?.id ?? null,
    (change, fileId) => {
      if (fileId === activeFile.value?.id) director?.checklistChanged(change)
    }
  )
  checklistWatcher.start()
})

onBeforeUnmount(() => {
  stopLoop()
  clearPhaseTimer()
  cancelGreeting()
  checklistWatcher?.stop()
  director?.dispose()
  window.removeEventListener('pointermove', onWindowPointerMove, true)
  window.removeEventListener('pointerup', onWindowPointerUp, true)
  window.removeEventListener('pointercancel', onWindowPointerUp, true)
  window.removeEventListener('blur', onWindowPointerUp)
  window.removeEventListener('keydown', onKeyDown, true)
  window.removeEventListener('resize', onResize)
  document.documentElement.removeEventListener('mouseleave', onDocumentLeave)
})
</script>

<style scoped>
.desk-buddy-layer {
  position: fixed;
  inset: 0;
  z-index: 1500;
  pointer-events: none;
  overflow: hidden;
}

/* Positioned over the element the buddy points at by the frame loop. */
.desk-buddy-highlight {
  position: absolute;
  left: 0;
  top: 0;
  border-radius: 8px;
  border: 2px dashed var(--buddy-color);
  background: color-mix(in srgb, var(--buddy-color) 10%, transparent);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--buddy-color) 18%, transparent);
  opacity: 0;
  transition: opacity 0.25s;
}

.desk-buddy-highlight.on {
  opacity: 1;
}

/* Positioned at the buddy's feet by the frame loop. */
.desk-buddy {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  -webkit-app-region: no-drag;
}

.desk-buddy-shadow {
  position: absolute;
  left: 0;
  top: -2px;
  width: 44px;
  height: 9px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.16);
  filter: blur(1px);
}

.desk-buddy-lift {
  position: absolute;
  left: 0;
  top: 0;
}

.desk-buddy-figure {
  position: absolute;
  left: -32px;
  top: -56px;
  width: 64px;
  height: 56px;
  transform-origin: 50% 100%;
}

.desk-buddy-sprite {
  width: 100%;
  height: 100%;
  pointer-events: auto;
  cursor: grab;
  touch-action: none;
  filter: drop-shadow(0 1px 0 rgba(0, 0, 0, 0.12));
}

.desk-buddy-sprite svg {
  display: block;
  overflow: visible;
}

.desk-buddy.held .desk-buddy-sprite {
  cursor: grabbing;
}

.entering .desk-buddy-figure {
  animation: desk-buddy-poof-in 0.4s cubic-bezier(0.3, 1.6, 0.5, 1);
}

.leaving .desk-buddy-figure {
  animation: desk-buddy-poof-out 0.28s ease-in forwards;
}

.leaving .desk-buddy-shadow,
.leaving .desk-buddy-overhead,
.leaving .desk-buddy-speech-anchor {
  opacity: 0;
  transition: opacity 0.2s;
}

@keyframes desk-buddy-poof-in {
  from {
    transform: scale(0.1, 0.1);
    opacity: 0;
  }
}

@keyframes desk-buddy-poof-out {
  40% {
    transform: scale(1.2, 0.8);
  }
  to {
    transform: scale(0.1, 1.4) translateY(-6px);
    opacity: 0;
  }
}

/* Above the head; lifted clear of a party hat by the frame loop. */
.desk-buddy-overhead {
  position: absolute;
  left: 0;
  top: -64px;
  width: 0;
  height: 0;
}

/* Beside the head rather than above it, so it never sits under the bubble. */
.desk-buddy-emote {
  position: absolute;
  /* On the right of the head, or the left near the window's right edge. */
  left: var(--emote-x, 30px);
  bottom: -20px;
  animation: desk-buddy-pop 0.22s cubic-bezier(0.3, 1.8, 0.5, 1);
}

/*
 * Positioned by the frame loop (see bubble.ts) so the whole bubble stays in
 * the window: over the head, slid in toward the middle near the sides, or
 * under the feet when there is no room above.
 */
.desk-buddy-speech-anchor {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
}

.desk-buddy-speech {
  --tail-x: 50%;
  position: absolute;
  left: 0;
  top: 0;
  box-sizing: border-box;
  max-width: 218px;
  width: max-content;
  padding: 3px 9px 4px;
  border-radius: 4px;
  background: var(--floatBgColor, #fff);
  color: var(--editorColor, #333);
  box-shadow:
    0 0 0 2px var(--editorColor80, #333),
    0 3px 0 2px rgba(0, 0, 0, 0.12);
  font: 600 12px/1.35 var(--codeFontFamily, ui-monospace, monospace);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  text-align: center;
  transform-origin: var(--tail-x) 100%;
  animation: desk-buddy-pop 0.22s cubic-bezier(0.3, 1.8, 0.5, 1);
}

.desk-buddy-speech.below {
  transform-origin: var(--tail-x) 0%;
}

/* Pixel tail pointing down at the head. */
.desk-buddy-speech::after {
  content: '';
  position: absolute;
  left: var(--tail-x);
  bottom: -6px;
  width: 6px;
  height: 6px;
  margin-left: -3px;
  background: var(--floatBgColor, #fff);
  box-shadow:
    2px 0 0 0 var(--editorColor80, #333),
    -2px 0 0 0 var(--editorColor80, #333),
    0 2px 0 0 var(--editorColor80, #333);
}

/* Under the feet the tail points up at the buddy instead. */
.desk-buddy-speech.below::after {
  top: -6px;
  bottom: auto;
  box-shadow:
    2px 0 0 0 var(--editorColor80, #333),
    -2px 0 0 0 var(--editorColor80, #333),
    0 -2px 0 0 var(--editorColor80, #333);
}

@keyframes desk-buddy-pop {
  from {
    transform: scale(0.4);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .entering .desk-buddy-figure,
  .leaving .desk-buddy-figure,
  .desk-buddy-emote,
  .desk-buddy-speech {
    animation-duration: 0.01s;
  }
}
</style>
