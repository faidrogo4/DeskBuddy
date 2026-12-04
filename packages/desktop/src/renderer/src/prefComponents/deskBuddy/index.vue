<template>
  <div class="pref-desk-buddy">
    <h4>{{ t('preferences.deskBuddy.title') }}</h4>
    <div class="buddy-preview">
      <svg
        :viewBox="`0 0 ${BUDDY.width} ${BUDDY.height}`"
        :width="BUDDY.width * 5"
        :height="BUDDY.height * 5"
        shape-rendering="crispEdges"
        aria-hidden="true"
      >
        <path
          v-for="layer of previewLayers"
          :key="layer.role"
          :d="layer.d"
          :fill="layer.fill"
        />
      </svg>
      <div class="buddy-preview-text">
        <div class="buddy-preview-name">
          {{ name }}
        </div>
        <div class="buddy-preview-hint">
          {{ t('preferences.deskBuddy.hint') }}
        </div>
      </div>
    </div>

    <Bool
      :description="t('preferences.deskBuddy.show')"
      :bool="deskBuddyVisible"
      :on-change="(value) => onChange('deskBuddyVisible', value)"
    />
    <text-box
      :description="t('preferences.deskBuddy.name')"
      :input="deskBuddyName"
      :default-value="DEFAULT_BUDDY_NAME"
      :emit-time="500"
      :on-change="onNameChange"
    />
    <color-swatch-row
      :label="t('preferences.deskBuddy.color')"
      :colors="swatches"
      :value="color === DEFAULT_BUDDY_COLOR ? undefined : color"
      :default-label="t('preferences.deskBuddy.defaultColor')"
      :custom-label="t('preferences.deskBuddy.customColor')"
      :on-change="(value) => onChange('deskBuddyColor', value ?? DEFAULT_BUDDY_COLOR)"
    />
    <Bool
      :description="t('preferences.deskBuddy.sounds')"
      :notes="t('preferences.deskBuddy.soundsNotes')"
      :bool="deskBuddySounds"
      :on-change="(value) => onChange('deskBuddySounds', value)"
    />
    <Bool
      :description="t('preferences.deskBuddy.commentary')"
      :notes="t('preferences.deskBuddy.commentaryNotes')"
      :bool="deskBuddyCommentary"
      :on-change="(value) => onChange('deskBuddyCommentary', value)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { DEFAULT_BUDDY_NAME, MAX_BUDDY_NAME_LENGTH, normalizeBuddyName } from 'common/deskBuddy'
import { usePreferencesStore, type PreferencesState } from '@/store/preferences'
import {
  BUDDY,
  BUDDY_COLOR_PRESETS,
  DEFAULT_BUDDY_COLOR,
  DEFAULT_POSE,
  normalizeColor,
  paletteFor,
  toPaths,
  type PixelRole
} from '@/components/deskBuddy/sprites'
import Bool from '../common/bool/index.vue'
import TextBox from '../common/textBox/index.vue'
import ColorSwatchRow from '../theme/ColorSwatchRow.vue'

const { t } = useI18n()
const preferencesStore = usePreferencesStore()
const { deskBuddyVisible, deskBuddyName, deskBuddyColor, deskBuddySounds, deskBuddyCommentary } =
  storeToRefs(preferencesStore)

const name = computed(() => normalizeBuddyName(deskBuddyName.value))
const color = computed(() => normalizeColor(deskBuddyColor.value))
// The "Default" pill stands for the default color, so it isn't offered twice.
const swatches = BUDDY_COLOR_PRESETS.filter((preset) => preset !== DEFAULT_BUDDY_COLOR)

const previewLayers = computed(() => {
  const palette = paletteFor(color.value)
  const paths = toPaths(
    BUDDY.compose({ ...DEFAULT_POSE, eyes: 'happy', mouth: 'smile', arms: 'wave', blush: true })
  )
  return (Object.keys(paths) as PixelRole[]).map((role) => ({
    role,
    d: paths[role]!,
    fill: palette[role]
  }))
})

const onChange = (type: keyof PreferencesState, value: unknown): void => {
  preferencesStore.SET_SINGLE_PREFERENCE({ type, value })
}

// Saved as typed (only capped) so trimming doesn't fight the cursor while the
// user is still typing; everything that shows the name normalizes it.
const onNameChange = (value: string): void => {
  onChange('deskBuddyName', Array.from(value).slice(0, MAX_BUDDY_NAME_LENGTH).join(''))
}
</script>

<style scoped>
.buddy-preview {
  display: flex;
  align-items: center;
  gap: 20px;
  margin: 8px 0 24px;
  padding: 16px 20px;
  border-radius: 10px;
  background: var(--itemBgColor);
  border: 1px solid var(--editorColor10);
}
.buddy-preview svg {
  flex: none;
}
.buddy-preview-name {
  font-size: 18px;
  font-weight: 600;
  color: var(--editorColor);
}
.buddy-preview-hint {
  margin-top: 4px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--editorColor60);
}
</style>
