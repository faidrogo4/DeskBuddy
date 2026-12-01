<template>
  <section
    class="theme-customizer"
    data-testid="theme-customizer"
  >
    <header class="customizer-head">
      <div>
        <h5 class="customizer-title">
          {{ t('preferences.theme.customize.title', { theme: themeLabel }) }}
        </h5>
        <p class="customizer-hint">
          {{ t('preferences.theme.customize.hint') }}
        </p>
      </div>
      <div
        v-if="confirmingReset"
        class="reset-confirm"
        role="group"
      >
        <span>{{ t('preferences.theme.customize.resetConfirm', { theme: themeLabel }) }}</span>
        <el-button
          size="small"
          type="primary"
          data-testid="theme-reset-confirm"
          @click="resetTheme"
        >
          {{ t('preferences.theme.customize.resetConfirmYes') }}
        </el-button>
        <el-button
          size="small"
          @click="confirmingReset = false"
        >
          {{ t('preferences.theme.customize.cancel') }}
        </el-button>
      </div>
      <el-button
        v-else
        size="small"
        data-testid="theme-reset"
        :disabled="!isCustomized"
        @click="confirmingReset = true"
      >
        {{ t('preferences.theme.customize.reset') }}
      </el-button>
    </header>

    <div class="font-row">
      <span class="swatch-label">{{ t('preferences.theme.customize.font') }}</span>
      <el-select
        :model-value="current.fontId ?? ''"
        data-testid="theme-font-select"
        @change="(value: string) => update({ fontId: value || undefined })"
      >
        <el-option
          :label="t('preferences.theme.customize.fontDefault')"
          value=""
        />
        <el-option
          v-for="font of CURATED_FONTS"
          :key="font.id"
          :label="font.label"
          :value="font.id"
        >
          <span :style="{ fontFamily: font.family }">{{ font.label }}</span>
        </el-option>
      </el-select>
    </div>

    <color-swatch-row
      v-for="slot of COLOR_SLOTS"
      :key="slot"
      :label="t(`preferences.theme.customize.${slot}`)"
      :colors="SWATCHES[slot][dark ? 'dark' : 'light']"
      :value="current[slot]"
      :default-label="t('preferences.theme.customize.default')"
      :custom-label="t('preferences.theme.customize.custom')"
      :disabled="slot === 'backgroundColor' && animated"
      :on-change="(color) => update({ [slot]: color })"
    />
    <p
      v-if="animated"
      class="customizer-note"
    >
      {{ t('preferences.theme.customize.backgroundAnimatedNote') }}
    </p>

    <p
      v-if="lowContrast"
      class="contrast-warning"
      role="status"
    >
      {{ t('preferences.theme.customize.contrastWarning', { ratio: textContrast.toFixed(1) }) }}
    </p>

    <div
      class="customizer-preview"
      :style="previewStyle"
    >
      <strong class="preview-heading">{{ t('preferences.theme.customize.previewHeading') }}</strong>
      <p>
        {{ t('preferences.theme.customize.previewBody') }}
        <span class="preview-link">{{ t('preferences.theme.customize.previewLink') }}</span>
        {{ ' ' }}<mark>{{ t('preferences.theme.customize.previewHighlight') }}</mark>
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { usePreferencesStore } from '@/store/preferences'
import { isAnimatedThemeId } from 'common/animatedThemes'
import {
  COLOR_SLOTS,
  CURATED_FONTS,
  MIN_TEXT_CONTRAST,
  SWATCHES,
  contrastRatio,
  getCuratedFontFamily,
  getReadingBackground,
  hasCustomization,
  isDarkTheme,
  sanitizeCustomization,
  type ThemeCustomization
} from '@/util/themeCustomization'
import ColorSwatchRow from './ColorSwatchRow.vue'
import { getThemeLabelKey } from './config'

const { t } = useI18n()
const preferenceStore = usePreferencesStore()
const { theme, themeCustomizations, editorFontFamily } = storeToRefs(preferenceStore)

const confirmingReset = ref(false)
watch(theme, () => {
  confirmingReset.value = false
})

const themeLabel = computed(() => t(`menu.theme.${getThemeLabelKey(theme.value)}`))
const current = computed<ThemeCustomization>(() =>
  sanitizeCustomization(themeCustomizations.value?.[theme.value])
)
const isCustomized = computed(() => hasCustomization(current.value))
const dark = computed(() => isDarkTheme(theme.value))
const animated = computed(() => isAnimatedThemeId(theme.value))

// The editor's text color when not overridden is whatever the theme sheet
// set; read it back so the contrast check covers custom backgrounds too.
const themeTextColor = (): string => {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--editorColor').trim()
  return /^#[0-9a-f]{6}$/i.test(value) ? value : dark.value ? '#e6e6e6' : '#333333'
}

const textContrast = computed(() => {
  const text = current.value.textColor ?? themeTextColor()
  return contrastRatio(text, getReadingBackground(theme.value, current.value))
})

// Only warn about choices the user made; built-in palettes are already checked.
const lowContrast = computed(
  () =>
    !!(current.value.textColor || current.value.backgroundColor) &&
    textContrast.value < MIN_TEXT_CONTRAST
)

const previewStyle = computed(() => ({
  fontFamily: getCuratedFontFamily(current.value.fontId) ?? (editorFontFamily.value || undefined)
}))

const save = (value: Record<string, ThemeCustomization>): void => {
  // A fresh plain object: IPC cannot clone the store's reactive proxy.
  preferenceStore.SET_SINGLE_PREFERENCE({ type: 'themeCustomizations', value })
}

const update = (patch: Partial<ThemeCustomization>): void => {
  const next = sanitizeCustomization({ ...current.value, ...patch })
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete next[key as keyof ThemeCustomization]
  }
  const all: Record<string, ThemeCustomization> = JSON.parse(
    JSON.stringify(themeCustomizations.value ?? {})
  )
  if (Object.keys(next).length) all[theme.value] = next
  else delete all[theme.value]
  save(all)
}

const resetTheme = (): void => {
  const all: Record<string, ThemeCustomization> = JSON.parse(
    JSON.stringify(themeCustomizations.value ?? {})
  )
  delete all[theme.value]
  save(all)
  confirmingReset.value = false
}
</script>

<style scoped>
.theme-customizer {
  margin: 24px 0 8px;
  padding: 16px 18px;
  border: 1px solid var(--editorColor10);
  border-radius: 8px;
  display: grid;
  gap: 14px;
  color: var(--editorColor);
}
.customizer-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.customizer-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.customizer-hint,
.customizer-note {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--editorColor60);
}
.reset-confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.font-row {
  display: grid;
  grid-template-columns: 150px minmax(0, 260px);
  align-items: center;
  gap: 12px;
  font-size: 14px;
}
.contrast-warning {
  margin: 0;
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 12px;
  background: rgba(209, 67, 67, 0.12);
  color: var(--editorColor);
  border-left: 3px solid #d14343;
}
.customizer-preview {
  padding: 14px 16px;
  border-radius: 6px;
  background: var(--editorBgColor);
  color: var(--editorColor);
  border: 1px solid var(--editorColor10);
}
.customizer-preview p {
  margin: 6px 0 0;
  line-height: 1.6;
}
.preview-heading {
  font-size: 18px;
  color: var(--headingColor, var(--editorColor));
}
.preview-link {
  color: var(--linkColor, var(--themeColor));
  text-decoration: underline;
}
.customizer-preview mark {
  padding: 0 2px;
}
</style>
