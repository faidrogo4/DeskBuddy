<template>
  <div class="pref-text-styles">
    <h4>{{ t('preferences.textStyles.title') }}</h4>
    <p class="intro">
      {{ t('preferences.textStyles.intro') }}
    </p>

    <section
      v-for="(style, index) of styles"
      :key="style.id"
      class="style-card"
      :data-style-id="style.id"
    >
      <div class="style-head">
        <span
          class="style-preview"
          :style="textStyleDeclarations(style)"
        >{{ style.name || t('preferences.textStyles.untitled') }}</span>
        <button
          type="button"
          class="shortcut"
          :title="t('preferences.textStyles.changeShortcut')"
          @click="editingShortcut = textStyleCommandId(index + 1)"
        >
          {{ shortcutFor(index) || t('preferences.textStyles.noShortcut') }}
        </button>
        <div class="style-actions">
          <el-button
            size="small"
            text
            :disabled="index === 0"
            :title="t('preferences.textStyles.moveUp')"
            :aria-label="t('preferences.textStyles.moveUp')"
            @click="save(moveTextStyle(styles, index, -1))"
          >
            <Top
              width="14"
              height="14"
            />
          </el-button>
          <el-button
            size="small"
            text
            :disabled="index === styles.length - 1"
            :title="t('preferences.textStyles.moveDown')"
            :aria-label="t('preferences.textStyles.moveDown')"
            @click="save(moveTextStyle(styles, index, 1))"
          >
            <Bottom
              width="14"
              height="14"
            />
          </el-button>
          <el-button
            size="small"
            text
            :title="t('preferences.textStyles.delete')"
            :aria-label="t('preferences.textStyles.delete')"
            @click="save(removeTextStyle(styles, index))"
          >
            <Delete
              width="14"
              height="14"
            />
          </el-button>
        </div>
      </div>

      <div class="field">
        <span class="field-label">{{ t('preferences.textStyles.name') }}</span>
        <el-input
          :model-value="style.name"
          size="small"
          :maxlength="40"
          @update:model-value="(name: string) => saveSoon(updateTextStyle(styles, index, { name }))"
        />
      </div>
      <color-swatch-row
        :label="t('preferences.textStyles.color')"
        :colors="TEXT_STYLE_COLORS"
        :value="style.color ?? undefined"
        :default-label="t('preferences.textStyles.themeColor')"
        :custom-label="t('preferences.textStyles.customColor')"
        :on-change="(color) => save(updateTextStyle(styles, index, { color: color ?? null }))"
      />
      <div class="field">
        <span class="field-label">{{ t('preferences.textStyles.look') }}</span>
        <div class="toggles">
          <el-checkbox
            :model-value="style.bold"
            :label="t('preferences.textStyles.bold')"
            @update:model-value="(bold: unknown) => save(updateTextStyle(styles, index, { bold: !!bold }))"
          />
          <el-checkbox
            :model-value="style.italic"
            :label="t('preferences.textStyles.italic')"
            @update:model-value="(italic: unknown) => save(updateTextStyle(styles, index, { italic: !!italic }))"
          />
          <el-checkbox
            :model-value="style.underline"
            :label="t('preferences.textStyles.underline')"
            @update:model-value="(underline: unknown) => save(updateTextStyle(styles, index, { underline: !!underline }))"
          />
        </div>
      </div>
      <div class="field">
        <span class="field-label">{{ t('preferences.textStyles.size') }}</span>
        <el-select
          :model-value="style.size"
          size="small"
          class="size-select"
          @update:model-value="(size: TextStyleSize) => save(updateTextStyle(styles, index, { size }))"
        >
          <el-option
            v-for="size of SIZES"
            :key="size"
            :label="t(`preferences.textStyles.sizes.${size}`)"
            :value="size"
          />
        </el-select>
      </div>
    </section>

    <p
      v-if="!styles.length"
      class="empty"
    >
      {{ t('preferences.textStyles.empty') }}
    </p>

    <form
      v-if="styles.length < MAX_TEXT_STYLES"
      class="add-style"
      @submit.prevent="addStyle"
    >
      <el-input
        v-model="newName"
        size="small"
        :maxlength="40"
        :placeholder="t('preferences.textStyles.newNamePlaceholder')"
      />
      <el-button
        size="small"
        native-type="submit"
        :disabled="!newName.trim()"
      >
        {{ t('preferences.textStyles.add') }}
      </el-button>
    </form>
    <p
      v-else
      class="notes"
    >
      {{ t('preferences.textStyles.limit', { max: MAX_TEXT_STYLES }) }}
    </p>
    <p class="notes">
      {{ t('preferences.textStyles.notes') }}
    </p>

    <key-input-dialog
      :show-with-id="editingShortcut"
      :on-commit="onShortcut"
    />
  </div>
</template>

<script setup lang="ts">
import log from 'electron-log'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { Bottom, Delete, Top } from '@element-plus/icons-vue'
import {
  MAX_TEXT_STYLES,
  readTextStyles,
  textStyleCommandId,
  textStyleDeclarations,
  type TextStyle,
  type TextStyleSize
} from 'common/textStyles'
import { usePreferencesStore } from '@/store/preferences'
import notice from '@/services/notification'
import ColorSwatchRow from '../theme/ColorSwatchRow.vue'
import KeyInputDialog from '../keybindings/key-input-dialog.vue'
import KeybindingConfigurator from '../keybindings/KeybindingConfigurator'
import {
  TEXT_STYLE_COLORS,
  addTextStyle,
  moveTextStyle,
  removeTextStyle,
  updateTextStyle
} from './textStyleList'

const SIZES: readonly TextStyleSize[] = ['small', 'normal', 'large', 'larger']

const { t } = useI18n()
const preferencesStore = usePreferencesStore()
const { textStyles } = storeToRefs(preferencesStore)

const styles = computed(() => readTextStyles(textStyles.value))
const newName = ref('')

let pendingSave: ReturnType<typeof setTimeout> | null = null

const save = (next: TextStyle[]): void => {
  if (pendingSave) clearTimeout(pendingSave)
  pendingSave = null
  preferencesStore.SET_SINGLE_PREFERENCE({ type: 'textStyles', value: next })
}

// Each save rebuilds the app menu, which lists the styles by name, so typing a
// name shows locally at once and is saved when the typing pauses.
const saveSoon = (next: TextStyle[]): void => {
  textStyles.value = next
  if (pendingSave) clearTimeout(pendingSave)
  pendingSave = setTimeout(() => save(next), 400)
}

onBeforeUnmount(() => {
  if (pendingSave) save(styles.value)
})

const addStyle = (): void => {
  if (!newName.value.trim()) return
  save(addTextStyle(styles.value, newName.value))
  newName.value = ''
}

// Shortcuts belong to positions in the list (the first style gets
// `format.text-style-1`), and are stored with the other key bindings.
const configurator = ref<KeybindingConfigurator | null>(null)
const accelerators = ref<Map<string, string>>(new Map())
const editingShortcut = ref<string | null>(null)

const refreshAccelerators = (): void => {
  const list = configurator.value?.getKeybindings() ?? []
  accelerators.value = new Map(list.map((entry) => [entry.id, entry.accelerator]))
}

const shortcutFor = (index: number): string => accelerators.value.get(textStyleCommandId(index + 1)) ?? ''

onMounted(() => {
  window.electron.ipcRenderer
    .invoke('mt::keybinding-get-pref-keybindings')
    .then(({ defaultKeybindings, userKeybindings }) => {
      configurator.value = new KeybindingConfigurator(defaultKeybindings, userKeybindings)
      refreshAccelerators()
    })
    .catch((error) => log.error('Error while loading key bindings for text styles:', error))
})

const onShortcut = (accelerator: string | null): void => {
  const id = editingShortcut.value
  editingShortcut.value = null
  if (!accelerator || !id || !configurator.value) return
  if (!configurator.value.change(id, accelerator)) {
    notice.notify({
      title: t('preferences.keybindings.shortcutInUse'),
      type: 'warning',
      message: t('preferences.keybindings.shortcutInUseMessage', { accelerator })
    })
    return
  }
  refreshAccelerators()
  configurator.value
    .save()
    .then((saved) => {
      if (!saved) {
        notice.notify({
          title: t('preferences.keybindings.failedToSave'),
          type: 'error',
          message: t('preferences.keybindings.saveError')
        })
      }
    })
    .catch((error) => log.error(error))
}
</script>

<style scoped>
.pref-text-styles {
  color: var(--editorColor);
  font-size: 14px;
}
.intro,
.notes,
.empty {
  line-height: 1.5;
  color: var(--editorColor60);
}
.notes,
.empty {
  font-size: 12px;
}
.style-card {
  display: grid;
  gap: 12px;
  margin: 16px 0;
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--itemBgColor);
  border: 1px solid var(--editorColor10);
}
.style-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.style-preview {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 16px;
}
.shortcut {
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid var(--editorColor30);
  background: var(--inputBgColor);
  color: var(--editorColor);
  font-family: monospace;
  font-size: 12px;
  cursor: pointer;
}
.shortcut:hover,
.shortcut:focus-visible {
  border-color: var(--themeColor);
}
.style-actions {
  display: flex;
}
.style-actions .el-button + .el-button {
  margin-left: 0;
}
/* The global disabled button look adds a box that icon-only text buttons lack. */
.style-actions .el-button.is-disabled {
  border-color: transparent;
  background: transparent;
}
.field {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}
.field .el-input {
  max-width: 280px;
}
.toggles {
  display: flex;
  gap: 4px;
}
.size-select {
  width: 160px;
}
.add-style {
  display: flex;
  gap: 8px;
  max-width: 420px;
  margin: 16px 0 8px;
}
</style>
