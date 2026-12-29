<template>
  <div class="pref-desk-buddy">
    <h4>{{ t('preferences.deskBuddy.title') }}</h4>
    <div class="buddy-preview">
      <buddy-sprite
        :species="speciesFor(character, deskBuddyPixelStyle)"
        :pose="WAVE_POSE"
        :color="color"
      />
      <div class="buddy-preview-text">
        <div class="buddy-preview-name">
          {{ name }}
        </div>
        <div class="buddy-preview-hint">
          {{ t('preferences.deskBuddy.hint') }}
        </div>
      </div>
    </div>

    <div class="buddy-characters">
      <span class="buddy-characters-label">{{ t('preferences.deskBuddy.character') }}</span>
      <div
        class="buddy-character-list"
        role="radiogroup"
        :aria-label="t('preferences.deskBuddy.character')"
      >
        <button
          v-for="option of characterOptions"
          :key="option.id"
          type="button"
          class="buddy-character"
          role="radio"
          :data-character="option.id"
          :aria-checked="option.id === character.id"
          :class="{ selected: option.id === character.id }"
          @click="pickCharacter(option.id)"
        >
          <buddy-sprite
            :species="speciesFor(option, deskBuddyPixelStyle)"
            :pose="DEFAULT_POSE"
            :color="option.id === character.id ? color : option.defaultColor"
            :scale="3"
          />
          <span>{{ t(`deskBuddy.characters.${option.id}`) }}</span>
        </button>
      </div>
      <div class="buddy-items-label">
        {{ t('preferences.deskBuddy.items', { name }) }}
      </div>
      <div class="buddy-items">
        <buddy-sprite
          v-for="item of character.items"
          :key="item"
          :data-item="item"
          :species="speciesFor(character, deskBuddyPixelStyle)"
          :pose="{ ...HAPPY_POSE, prop: item }"
          :color="color"
          :scale="3"
          :top="4"
        />
      </div>
    </div>

    <Bool
      :description="t('preferences.deskBuddy.pixelStyle')"
      :notes="t('preferences.deskBuddy.pixelStyleNotes')"
      :bool="deskBuddyPixelStyle"
      :on-change="(value) => onChange('deskBuddyPixelStyle', value)"
    />
    <Bool
      :description="t('preferences.deskBuddy.show')"
      :bool="deskBuddyVisible"
      :on-change="(value) => onChange('deskBuddyVisible', value)"
    />
    <text-box
      :description="t('preferences.deskBuddy.name')"
      :input="deskBuddyName"
      :default-value="character.defaultName"
      :emit-time="500"
      :on-change="onNameChange"
    />
    <color-swatch-row
      :label="t('preferences.deskBuddy.color')"
      :colors="swatches"
      :value="color === character.defaultColor ? undefined : color"
      :default-label="t('preferences.deskBuddy.defaultColor')"
      :custom-label="t('preferences.deskBuddy.customColor')"
      :on-change="(value) => onChange('deskBuddyColor', value ?? character.defaultColor)"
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
import { MAX_BUDDY_NAME_LENGTH, normalizeBuddyName } from 'common/deskBuddy'
import { usePreferencesStore, type PreferencesState } from '@/store/preferences'
import {
  BUDDY_COLOR_PRESETS,
  DEFAULT_POSE,
  normalizeColor,
  type Pose
} from '@/components/deskBuddy/sprites'
import { CHARACTER_IDS, CHARACTERS, characterFor, speciesFor } from '@/components/deskBuddy/characters'
import { pickCharacter } from '@/components/deskBuddy/pickCharacter'
import BuddySprite from '@/components/deskBuddy/BuddySprite.vue'
import Bool from '../common/bool/index.vue'
import TextBox from '../common/textBox/index.vue'
import ColorSwatchRow from '../theme/ColorSwatchRow.vue'

const { t } = useI18n()
const preferencesStore = usePreferencesStore()
const {
  deskBuddyVisible,
  deskBuddyName,
  deskBuddyColor,
  deskBuddyCharacter,
  deskBuddyPixelStyle,
  deskBuddySounds,
  deskBuddyCommentary
} = storeToRefs(preferencesStore)

const WAVE_POSE: Pose = { ...DEFAULT_POSE, eyes: 'happy', mouth: 'smile', arms: 'wave', blush: true }
const HAPPY_POSE: Pose = { ...DEFAULT_POSE, eyes: 'happy', mouth: 'smile' }
const characterOptions = CHARACTER_IDS.map((id) => CHARACTERS[id])
const character = computed(() => characterFor(deskBuddyCharacter.value))

const name = computed(() => normalizeBuddyName(deskBuddyName.value))
const color = computed(() => normalizeColor(deskBuddyColor.value))
// The "Default" pill stands for the character's own color, so it isn't offered twice.
const swatches = computed(() =>
  BUDDY_COLOR_PRESETS.filter((preset) => preset !== character.value.defaultColor)
)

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
.buddy-characters {
  margin: 0 0 20px;
}
.buddy-characters-label,
.buddy-items-label {
  display: block;
  margin-bottom: 8px;
  font-size: 14px;
  color: var(--editorColor);
}
.buddy-items-label {
  margin-top: 14px;
  font-size: 13px;
  color: var(--editorColor60);
}
.buddy-character-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.buddy-character {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 104px;
  padding: 10px 6px 8px;
  border-radius: 8px;
  border: 2px solid var(--editorColor10);
  background: var(--itemBgColor);
  color: var(--editorColor80);
  font-size: 12px;
  line-height: 1.3;
  cursor: pointer;
}
.buddy-character:hover {
  border-color: var(--editorColor30);
}
.buddy-character.selected {
  border-color: var(--themeColor);
  color: var(--editorColor);
}
.buddy-items {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 14px;
}
.buddy-preview-hint {
  margin-top: 4px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--editorColor60);
}
</style>
