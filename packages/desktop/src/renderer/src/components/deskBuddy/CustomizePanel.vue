<template>
  <div
    ref="panel"
    class="desk-buddy-panel"
    role="dialog"
    :aria-label="t('deskBuddy.customize.title', { name })"
    :style="{ left: `${position.left}px`, top: `${position.top}px` }"
    @keydown.esc.stop="close"
  >
    <div class="panel-title">
      {{ t('deskBuddy.customize.title', { name }) }}
    </div>

    <label class="panel-field">
      <span>{{ t('deskBuddy.customize.name') }}</span>
      <input
        ref="nameInput"
        v-model="draftName"
        type="text"
        :maxlength="MAX_BUDDY_NAME_LENGTH"
        :placeholder="DEFAULT_BUDDY_NAME"
        spellcheck="false"
        @keydown.enter.prevent="close"
        @blur="commitName"
      >
    </label>

    <div class="panel-field">
      <span>{{ t('deskBuddy.customize.color') }}</span>
      <div
        class="panel-swatches"
        role="radiogroup"
        :aria-label="t('deskBuddy.customize.color')"
      >
        <button
          v-for="preset of BUDDY_COLOR_PRESETS"
          :key="preset"
          type="button"
          class="panel-swatch"
          role="radio"
          :aria-checked="color === preset"
          :aria-label="preset"
          :title="preset"
          :class="{ selected: color === preset }"
          :style="{ background: preset }"
          @click="emit('recolor', preset)"
        />
        <label
          class="panel-swatch panel-swatch-custom"
          :class="{ selected: isCustomColor }"
          :title="t('deskBuddy.customize.customColor')"
          :style="isCustomColor ? { background: color } : undefined"
        >
          <span v-if="!isCustomColor">+</span>
          <input
            type="color"
            :aria-label="t('deskBuddy.customize.customColor')"
            :value="color"
            @change="emit('recolor', ($event.target as HTMLInputElement).value)"
          >
        </label>
      </div>
    </div>

    <label class="panel-check">
      <input
        type="checkbox"
        :checked="sounds"
        @change="emit('sounds', ($event.target as HTMLInputElement).checked)"
      >
      <span>{{ t('deskBuddy.customize.sounds') }}</span>
    </label>

    <div class="panel-actions">
      <button
        type="button"
        class="panel-done"
        @click="close"
      >
        {{ t('deskBuddy.customize.done') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DEFAULT_BUDDY_NAME, MAX_BUDDY_NAME_LENGTH, normalizeBuddyName } from 'common/deskBuddy'
import { BUDDY_COLOR_PRESETS } from './sprites'

const PANEL_WIDTH = 248
const PANEL_HEIGHT = 230

const props = defineProps<{
  name: string
  color: string
  sounds: boolean
  /** Window point the panel opens beside: the buddy's head. */
  anchor: { x: number; y: number }
}>()

const emit = defineEmits<{
  rename: [name: string]
  recolor: [color: string]
  sounds: [enabled: boolean]
  close: []
}>()

const { t } = useI18n()
const panel = ref<HTMLElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)
const draftName = ref(props.name)

const isCustomColor = computed(() => !(BUDDY_COLOR_PRESETS as readonly string[]).includes(props.color))

const position = computed(() => {
  const clamp = (value: number, min: number, max: number): number =>
    Math.min(Math.max(value, min), Math.max(min, max))
  const opensLeft = props.anchor.x + 40 + PANEL_WIDTH > window.innerWidth - 8
  return {
    left: clamp(
      opensLeft ? props.anchor.x - 40 - PANEL_WIDTH : props.anchor.x + 40,
      8,
      window.innerWidth - PANEL_WIDTH - 8
    ),
    top: clamp(props.anchor.y - 20, 40, window.innerHeight - PANEL_HEIGHT - 8)
  }
})

const commitName = (): void => {
  const name = normalizeBuddyName(draftName.value)
  draftName.value = name
  if (name !== props.name) emit('rename', name)
}

const close = (): void => {
  commitName()
  emit('close')
}

const onPointerDownOutside = (event: PointerEvent): void => {
  if (panel.value && !panel.value.contains(event.target as Node)) close()
}

onMounted(() => {
  // Capture: the editor stops some pointerdowns from bubbling.
  window.addEventListener('pointerdown', onPointerDownOutside, true)
  nextTick(() => {
    nameInput.value?.focus()
    nameInput.value?.select()
  }).catch(() => {})
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onPointerDownOutside, true)
})
</script>

<style scoped>
.desk-buddy-panel {
  position: fixed;
  z-index: 1600;
  width: 248px;
  box-sizing: border-box;
  padding: 14px 16px 12px;
  border-radius: 10px;
  border: 1px solid var(--floatBorderColor);
  background: var(--floatBgColor);
  box-shadow: var(--floatShadow);
  color: var(--editorColor);
  font-size: 13px;
  pointer-events: auto;
  animation: desk-buddy-panel-in 0.14s ease-out;
}
@keyframes desk-buddy-panel-in {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.97);
  }
}
.panel-title {
  font-weight: 600;
  margin-bottom: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.panel-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
  color: var(--editorColor80);
}
.panel-field input[type='text'] {
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--floatBorderColor);
  background: var(--inputBgColor);
  color: var(--editorColor);
  font-size: 13px;
  outline: none;
}
.panel-field input[type='text']:focus {
  border-color: var(--themeColor);
}
.panel-swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.panel-swatch {
  position: relative;
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid var(--editorColor30);
  cursor: pointer;
  box-sizing: border-box;
}
.panel-swatch.selected,
.panel-swatch:focus-visible {
  outline: 2px solid var(--themeColor);
  outline-offset: 2px;
}
.panel-swatch-custom {
  display: grid;
  place-items: center;
  background: var(--inputBgColor);
  color: var(--editorColor60);
  font-size: 15px;
  line-height: 1;
}
.panel-swatch-custom input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: inherit;
}
.panel-check {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--editorColor80);
  cursor: pointer;
}
.panel-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}
.panel-done {
  padding: 4px 14px;
  border-radius: 6px;
  border: none;
  background: var(--themeColor);
  color: #fff;
  font-size: 13px;
  cursor: pointer;
}
.panel-done:focus-visible {
  outline: 2px solid var(--themeColor);
  outline-offset: 2px;
}
</style>
