<template>
  <div class="pref-theme">
    <h4>{{ t('preferences.theme.title') }}</h4>
    <template
      v-for="group of themeGroups"
      :key="group.id"
    >
      <h5 class="theme-group-title">
        {{ t(group.labelKey) }}
      </h5>
      <section class="offcial-themes">
        <div
          v-for="themeItem of themes.filter((item) => item.group === group.id)"
          :key="themeItem.name"
          class="theme"
          :class="[
            themeItem.name,
            {
              active: themeItem.name === theme,
              disabled: followSystemTheme
            }
          ]"
          :style="animatedCardStyle(themeItem.name)"
          :data-theme="themeItem.name"
          @click="onCardClick(themeItem.name)"
          @mouseenter="onCardEnter($event, themeItem.name)"
          @mousemove="onCardMove($event, themeItem.name)"
          @mouseleave="onCardLeave"
        >
          <!-- The preview is rendered from the bundled theme.md, not user input. -->
          <!-- eslint-disable vue/no-v-html -->
          <div
            class="theme-card-text"
            :class="{ 'animated-card-surface': themeItem.group === 'animated' }"
            :style="animatedSurfaceStyle(themeItem.name)"
            v-html="themeItem.html"
          />
          <!-- eslint-enable vue/no-v-html -->
          <div
            class="theme-swatches"
            role="img"
            :aria-label="swatchSummary(themeItem.name)"
            data-testid="theme-swatches"
          >
            <span
              v-for="swatch of getThemeSwatches(themeItem.name)"
              :key="swatch.role"
              class="theme-swatch"
              :title="`${t(SWATCH_LABEL_KEYS[swatch.role])} ${swatch.color}`"
              :style="{ background: swatch.fill }"
            />
          </div>
        </div>
      </section>
      <Bool
        v-if="group.id === 'animated'"
        :description="t('preferences.theme.animateBackground')"
        :notes="t('preferences.theme.animateBackgroundNotes')"
        :bool="animateThemeBackground"
        :on-change="(value) => onSelectChange('animateThemeBackground', value)"
      />
    </template>
    <theme-hover-preview
      :theme-id="hovered?.id ?? null"
      :anchor="hovered?.box ?? null"
      :label="hovered ? themeLabel(hovered.id) : ''"
    />
    <theme-customizer />
    <separator />

    <Bool
      :description="t('preferences.theme.followSystemTheme')"
      :bool="followSystemTheme"
      :on-change="(value) => onSelectChange('followSystemTheme', value)"
    />

    <compound v-if="followSystemTheme">
      <template #head>
        <h6 class="title">
          {{ t('preferences.theme.modeThemes') }}
        </h6>
      </template>
      <template #children>
        <cur-select
          :description="t('preferences.theme.lightModeTheme')"
          :value="lightModeTheme"
          :options="themeOptions"
          :on-change="(value) => onSelectChange('lightModeTheme', value)"
        />

        <cur-select
          :description="t('preferences.theme.darkModeTheme')"
          :value="darkModeTheme"
          :options="themeOptions"
          :on-change="(value) => onSelectChange('darkModeTheme', value)"
        />
      </template>
    </compound>

    <div class="custom-css">
      <div class="description">
        {{ t('preferences.theme.customCss') }}
      </div>
      <textarea
        class="custom-css-input"
        rows="10"
        :value="customCss"
        @change="
          (event: Event) =>
            onSelectChange('customCss', (event.target as HTMLTextAreaElement).value)
        "
      />
    </div>
    <separator v-show="false" />
    <section
      v-show="false"
      class="import-themes ag-underdevelop"
    >
      <div>
        <span>{{ t('preferences.theme.openThemesFolder') }}</span>
        <el-button size="small">
          {{ t('preferences.theme.openFolder') }}
        </el-button>
      </div>

      <div>
        <span>{{ t('preferences.theme.importCustomThemes') }}</span>
        <el-button size="small">
          {{ t('preferences.theme.importTheme') }}
        </el-button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { usePreferencesStore } from '@/store/preferences'
import type { PreferencesState } from '@/store/preferences'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import themeMd from './theme.md?raw'
import { themes as configThemes, getThemeLabelKey } from './config'
import type { ThemeGroup } from './config'
import markdownToHtml from '@/util/markdownToHtml'
import Bool from '../common/bool/index.vue'
import CurSelect from '../common/select/index.vue'
import Separator from '../common/separator/index.vue'
import Compound from '../common/compound/index.vue'
import type { PrefSelectOption } from '../common/types'
import { getAnimatedTheme } from 'common/animatedThemes'
import ThemeCustomizer from './ThemeCustomizer.vue'
import ThemeHoverPreview from './ThemeHoverPreview.vue'
import { getThemeSwatches } from './palette'
import type { SwatchRole } from './palette'

interface ThemePreview {
  name: string
  group: ThemeGroup
  html: string
}

const themeGroups: ReadonlyArray<{ id: ThemeGroup; labelKey: string }> = [
  { id: 'light', labelKey: 'preferences.theme.lightThemes' },
  { id: 'dark', labelKey: 'preferences.theme.darkThemes' },
  { id: 'custom', labelKey: 'preferences.theme.customThemes' },
  { id: 'animated', labelKey: 'preferences.theme.animatedThemes' }
]

const themes = ref<ThemePreview[]>([])

const { t } = useI18n()
const preferenceStore = usePreferencesStore()

const {
  followSystemTheme,
  lightModeTheme,
  darkModeTheme,
  theme,
  customCss,
  animateThemeBackground
} = storeToRefs(preferenceStore)

const themeLabel = (id: string): string => t(`menu.theme.${getThemeLabelKey(id)}`)

// Generate dropdown options from configThemes
const themeOptions = computed<PrefSelectOption<string>[]>(() =>
  configThemes.map((theme) => ({
    label: themeLabel(theme.name),
    value: theme.name
  }))
)

const SWATCH_LABEL_KEYS: Readonly<Record<SwatchRole, string>> = {
  scene: 'preferences.theme.swatchScene',
  background: 'preferences.theme.swatchBackground',
  sidebar: 'preferences.theme.swatchSidebar',
  text: 'preferences.theme.swatchText',
  heading: 'preferences.theme.swatchHeading',
  accent: 'preferences.theme.swatchAccent',
  link: 'preferences.theme.swatchLink',
  code: 'preferences.theme.swatchCode'
}

const swatchSummary = (id: string): string =>
  `${t('preferences.theme.palette')}: ` +
  getThemeSwatches(id)
    .map((swatch) => `${t(SWATCH_LABEL_KEYS[swatch.role])} ${swatch.color}`)
    .join(', ')

// Hovering a card for a moment shows a small mock of the editor in that theme.
const HOVER_DELAY_MS = 250
// Wait this long after the last scroll event before looking for the card
// under the pointer again (smooth wheel scrolling sends a burst of them).
const SCROLL_SETTLE_MS = 150
const hovered = ref<{ id: string; box: DOMRect } | null>(null)
let hoverTimer: ReturnType<typeof setTimeout> | undefined
let scrollTimer: ReturnType<typeof setTimeout> | undefined
// The card the pending timer will show, so pointer moves inside it don't restart the wait.
let pendingId: string | null = null
let pointer: { x: number; y: number } | null = null
// A click closes the preview until the pointer leaves that card.
let dismissedId: string | null = null

const hidePreview = (): void => {
  clearTimeout(hoverTimer)
  pendingId = null
  hovered.value = null
}

const contains = (box: DOMRect, { x, y }: { x: number; y: number }): boolean =>
  x >= box.left && x <= box.right && y >= box.top && y <= box.bottom

const showAfterDelay = (card: HTMLElement, id: string): void => {
  clearTimeout(hoverTimer)
  pendingId = id
  // Moving between cards swaps the preview at once; a fresh hover waits a beat.
  const delay = hovered.value ? 0 : HOVER_DELAY_MS
  hoverTimer = setTimeout(() => {
    pendingId = null
    if (!card.isConnected) return
    const box = card.getBoundingClientRect()
    // The card may have scrolled away from the pointer while we waited.
    if (pointer && !contains(box, pointer)) return
    hovered.value = { id, box }
  }, delay)
}

const onCardEnter = (event: MouseEvent, id: string): void => {
  pointer = { x: event.clientX, y: event.clientY }
  showAfterDelay(event.currentTarget as HTMLElement, id)
}

// A scroll or a missed mouseenter can leave the pointer resting on a card with
// nothing pending; the next small move over it brings the preview back.
const onCardMove = (event: MouseEvent, id: string): void => {
  pointer = { x: event.clientX, y: event.clientY }
  if (hovered.value?.id === id || pendingId === id || dismissedId === id) return
  showAfterDelay(event.currentTarget as HTMLElement, id)
}

const onCardLeave = (): void => {
  dismissedId = null
  clearTimeout(hoverTimer)
  pendingId = null
  hoverTimer = setTimeout(hidePreview, 60)
}

const onCardClick = (id: string): void => {
  hidePreview()
  dismissedId = id
  if (!followSystemTheme.value) onSelectChange('theme', id)
}

// The preview is pinned to where the card was, so it hides while the page
// scrolls. Once scrolling settles, whatever card now sits under the pointer
// gets its preview, so wheeling down to a theme and stopping on it shows it.
const onScroll = (): void => {
  hidePreview()
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => {
    if (!pointer) return
    const card = document
      .elementFromPoint(pointer.x, pointer.y)
      ?.closest<HTMLElement>('.offcial-themes .theme[data-theme]')
    const id = card?.dataset.theme
    if (card && id && id !== dismissedId) showAfterDelay(card, id)
  }, SCROLL_SETTLE_MS)
}

const onPointerMove = (event: MouseEvent): void => {
  pointer = { x: event.clientX, y: event.clientY }
}

const onPointerOut = (event: MouseEvent): void => {
  // Left the window: nothing is under the pointer any more.
  if (!event.relatedTarget) pointer = null
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('mousemove', onPointerMove, true)
  document.addEventListener('mouseout', onPointerOut)
})
onBeforeUnmount(() => {
  hidePreview()
  clearTimeout(scrollTimer)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('mousemove', onPointerMove, true)
  document.removeEventListener('mouseout', onPointerOut)
})

const rgba = (hex: string, alpha: number): string => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

// Animated cards show the scene's palette behind a small reading surface,
// the same layering the editor uses, so the preview reads like the real thing.
const animatedCardStyle = (id: string): Record<string, string> | undefined => {
  const def = getAnimatedTheme(id)
  return def ? { background: def.preview, padding: '10px' } : undefined
}

const animatedSurfaceStyle = (id: string): Record<string, string> | undefined => {
  const def = getAnimatedTheme(id)
  if (!def) return undefined
  return {
    background: rgba(def.surface, def.surfaceAlpha),
    color: def.text,
    '--preview-link': def.link
  }
}

onMounted(async () => {
  const newThemes: ThemePreview[] = []
  for (const theme of configThemes) {
    const html = await markdownToHtml(themeMd.replace(/{theme}/, theme.name))
    newThemes.push({
      name: theme.name,
      group: theme.group,
      html
    })
  }
  themes.value = newThemes
})

const onSelectChange = (type: keyof PreferencesState, value: unknown): void => {
  preferenceStore.SET_SINGLE_PREFERENCE({ type, value })
}
</script>

<style>
.theme-group-title {
  margin: 20px 0 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--editorColor80);
}

.offcial-themes {
  margin-top: 12px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  & .theme {
    cursor: pointer;
    width: 100%;
    height: 128px;
    margin: 0;
    padding: 16px 18px 10px 32px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--editorBgColor);
    color: var(--editorColor);
    box-sizing: border-box;
    box-shadow: 0 9px 28px -9px rgba(0, 0, 0, 0.4);
    border-radius: 5px;
    transition: opacity 0.2s ease;

    &.dark {
      color: rgba(255, 255, 255, 0.7);
      background: #221d1c;
      & a {
        color: #ff8a70;
      }
    }
    &.light {
      color: rgba(0, 0, 0, 0.7);
      background: rgba(255, 255, 255, 1);
      & a {
        color: rgba(201, 62, 40, 1);
      }
    }
    &.graphite {
      color: rgba(43, 48, 50, 0.7);
      background: #f7f7f7;
      & a {
        color: rgb(104, 134, 170);
      }
    }
    &.material-dark {
      color: rgba(171, 178, 191, 0.8);
      background: #34393f;
      & a {
        color: #f48237;
      }
    }
    &.one-dark {
      color: #9da5b4;
      background: #282c34;
      & a {
        color: rgba(226, 192, 141, 1);
      }
    }
    &.ulysses {
      color: rgba(101, 101, 101, 0.7);
      background: #f3f3f3;
      & a {
        color: rgb(12, 139, 186);
      }
    }

    /* New gogh themes - Dark */
    &.dracula {
      color: #f8f8f2;
      background: #282a36;
      & a {
        color: #bd93f9;
      }
    }
    &.nord {
      color: #d8dee9;
      background: #2e3440;
      & a {
        color: #81a1c1;
      }
    }
    &.catppuccin-mocha {
      color: #cdd6f4;
      background: #1e1e2e;
      & a {
        color: #89b4fa;
      }
    }
    &.gruvbox-dark {
      color: #ebdbb2;
      background: #282828;
      & a {
        color: #83a598;
      }
    }
    &.tokyo-night {
      color: #c0caf5;
      background: #1a1b26;
      & a {
        color: #7aa2f7;
      }
    }
    &.tokyo-night-storm {
      color: #c0caf5;
      background: #24283b;
      & a {
        color: #7aa2f7;
      }
    }
    &.solarized-dark {
      color: #839496;
      background: #002b36;
      & a {
        color: #268bd2;
      }
    }
    &.ayu-dark {
      color: #b3b1ad;
      background: #0a0e14;
      & a {
        color: #39bae6;
      }
    }
    &.ayu-mirage {
      color: #cbccc6;
      background: #1f2430;
      & a {
        color: #ffcc66;
      }
    }
    &.everforest-dark {
      color: #d3c6aa;
      background: #2d353b;
      & a {
        color: #a7c080;
      }
    }
    &.rose-pine {
      color: #e0def4;
      background: #191724;
      & a {
        color: #c4a7e7;
      }
    }
    &.rose-pine-moon {
      color: #e0def4;
      background: #232136;
      & a {
        color: #c4a7e7;
      }
    }
    &.monokai-pro {
      color: #fcfcfa;
      background: #2d2a2e;
      & a {
        color: #ffd866;
      }
    }
    &.synthwave-84 {
      color: #ffffff;
      background: #262335;
      & a {
        color: #ff7edb;
      }
    }
    &.horizon-dark {
      color: #d5d8da;
      background: #1c1e26;
      & a {
        color: #e95678;
      }
    }
    &.palenight {
      color: #a6accd;
      background: #292d3e;
      & a {
        color: #82aaff;
      }
    }
    &.oxocarbon-dark {
      color: #f2f4f8;
      background: #161616;
      & a {
        color: #78a9ff;
      }
    }
    &.kanagawa {
      color: #dcd7ba;
      background: #1f1f28;
      & a {
        color: #7e9cd8;
      }
    }
    &.nightfox {
      color: #cdcecf;
      background: #192330;
      & a {
        color: #719cd6;
      }
    }
    &.cyberdream {
      color: #ffffff;
      background: #16181a;
      & a {
        color: #5ea1ff;
      }
    }

    /* New gogh themes - Light */
    &.catppuccin-latte {
      color: #4c4f69;
      background: #eff1f5;
      & a {
        color: #1e66f5;
      }
    }
    &.gruvbox-light {
      color: #3c3836;
      background: #fbf1c7;
      & a {
        color: #458588;
      }
    }
    &.tokyo-night-light {
      color: #343b58;
      background: #d5d6db;
      & a {
        color: #34548a;
      }
    }
    &.solarized-light {
      color: #657b83;
      background: #fdf6e3;
      & a {
        color: #268bd2;
      }
    }
    &.ayu-light {
      color: #575f66;
      background: #fafafa;
      & a {
        color: #399ee6;
      }
    }
    &.everforest-light {
      color: #5c6a72;
      background: #fdf6e3;
      & a {
        color: #8da101;
      }
    }
    &.rose-pine-dawn {
      color: #575279;
      background: #faf4ed;
      & a {
        color: #907aa9;
      }
    }

    /* DeskBuddy custom themes */
    &.caret-light {
      color: #2a2f3a;
      background: #ffffff;
      & a {
        color: #3152d4;
      }
    }
    &.caret-dark {
      color: #c9cedb;
      background: #181b23;
      & a {
        color: #8ea6ff;
      }
    }
    &.spine-light {
      color: #2d3140;
      background: #fdfcf8;
      & a {
        color: #9a5f00;
      }
    }
    &.spine-dark {
      color: #c8ccd8;
      background: #161b28;
      & a {
        color: #f5b544;
      }
    }

    & .theme-card-text {
      flex: 1;
      min-height: 0;
    }

    /* The theme's real colors, read from its stylesheet (see palette.ts). */
    & .theme-swatches {
      flex: none;
      display: flex;
      gap: 5px;
      margin-top: 8px;
    }
    & .theme-swatch {
      width: 13px;
      height: 13px;
      border-radius: 50%;
      box-shadow:
        0 0 0 1px rgba(127, 127, 127, 0.45),
        inset 0 0 0 1px rgba(255, 255, 255, 0.08);
    }

    /* Animated themes: inner reading surface over the scene gradient */
    & .animated-card-surface {
      padding: 6px 12px;
      border-radius: 6px;
      box-sizing: border-box;
      overflow: hidden;
      & a {
        color: var(--preview-link);
      }
      & h3::before {
        display: none;
      }
    }

    /* Disabled state when followSystemTheme is on */
    &.disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    /* Active theme - use outline instead of border to avoid layout shift? */
    &.active {
      box-shadow: var(--floatShadow);
      outline: 2px solid var(--themeColor);
      outline-offset: -2px;
    }

    /* Active + disabled: slightly more visible */
    &.disabled.active {
      opacity: 0.7;
    }
  }
  & h3 {
    position: relative;
    margin: 0;
    font-size: 16px;
    color: currentColor;
    cursor: pointer;
    &::before {
      content: 'h3';
      position: absolute;
      top: 4px;
      left: -20px;
      display: block;
      width: 10px;
      height: 10px;
      font-size: 12px;
      opacity: 0.5;
    }
  }
  & p {
    margin: 6px 0 0;
    font-size: 12px;
    line-height: 1.5;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.custom-css {
  margin: 20px 0;
  font-size: 14px;
  color: var(--editorColor);
  & .description {
    margin-bottom: 10px;
  }
  & .custom-css-input {
    width: 100%;
    background: transparent;
    color: var(--editorColor);
    border: 1px solid var(--editorColor10);
    border-radius: 4px;
    padding: 8px 10px;
    font-family: 'DejaVu Sans Mono', 'Source Code Pro', 'Droid Sans Mono', Consolas, monospace;
    font-size: 12px;
    line-height: 1.5;
    box-sizing: border-box;
    resize: vertical;
  }
  & .custom-css-input:focus {
    outline: none;
    border-color: var(--themeColor);
  }
}

.import-themes {
  padding: 10px 0;
  display: flex;
  justify-content: space-around;
  color: var(--editorColor);
  & > div {
    display: flex;
    flex-direction: column;
    & > span {
      display: inline-block;
      margin-bottom: 20px;
    }
  }
}
</style>
