<template>
  <div class="pref-spellchecker">
    <h4>{{ t('preferences.spellchecker.title') }}</h4>
    <compound>
      <template #head>
        <bool
          :description="t('preferences.spellchecker.enableSpellChecking')"
          :bool="spellcheckerEnabled"
          :on-change="handleSpellcheckerEnabled"
        />
      </template>
      <template #children>
        <bool
          :description="t('preferences.spellchecker.hideMarksForErrors')"
          :bool="spellcheckerNoUnderline"
          :disable="!spellcheckerEnabled"
          :on-change="(value) => onSelectChange('spellcheckerNoUnderline', value)"
        />
        <bool
          v-show="isOsx"
          :description="t('preferences.spellchecker.autoDetectLanguage')"
          :bool="true"
          :disable="true"
          :on-change="noop"
        />
        <cur-select
          v-show="!isOsx"
          :description="t('preferences.spellchecker.defaultLanguage')"
          :value="spellcheckerLanguage"
          :options="availableDictionaries"
          :disable="!spellcheckerEnabled"
          :on-change="handleSpellcheckerLanguage"
        />
      </template>
    </compound>

    <h6 class="title">
      {{ t('preferences.spellchecker.typingAssistance.title') }}
    </h6>
    <bool
      :description="t('preferences.spellchecker.typingAssistance.autoCorrect')"
      :detailed-description="t('preferences.spellchecker.typingAssistance.autoCorrectDetail')"
      :bool="autoCorrectEnabled"
      :on-change="(value) => onSelectChange('autoCorrectEnabled', value)"
    />
    <bool
      :description="t('preferences.spellchecker.typingAssistance.wordCompletion')"
      :detailed-description="t('preferences.spellchecker.typingAssistance.wordCompletionDetail')"
      :bool="wordCompletionEnabled"
      :on-change="(value) => onSelectChange('wordCompletionEnabled', value)"
    />

    <div
      v-if="isOsx && spellcheckerEnabled"
      class="description"
    >
      {{ t('preferences.spellchecker.autoDetectDescription') }}
    </div>

    <div v-if="!isOsx && spellcheckerEnabled">
      <h6 class="title">
        {{ t('preferences.spellchecker.customDictionary.title') }}
      </h6>
      <div class="description">
        {{ t('preferences.spellchecker.customDictionary.description') }}
      </div>
      <form
        class="add-word"
        @submit.prevent="handleAddWord"
      >
        <el-input
          v-model="newWord"
          size="small"
          :placeholder="t('preferences.spellchecker.customDictionary.addPlaceholder')"
          :aria-label="t('preferences.spellchecker.customDictionary.addPlaceholder')"
          @input="addWordError = ''"
        />
        <el-button
          size="small"
          native-type="submit"
          :disabled="!newWord.trim()"
        >
          {{ t('preferences.spellchecker.customDictionary.add') }}
        </el-button>
      </form>
      <div
        v-if="addWordError"
        class="add-word-error"
        role="alert"
      >
        {{ addWordError }}
      </div>
      <el-table
        :data="wordsInCustomDictionary"
        :empty-text="t('preferences.spellchecker.customDictionary.noWordsAvailable')"
        style="width: 100%"
      >
        <el-table-column
          prop="word"
          :label="t('preferences.spellchecker.customDictionary.word')"
        />

        <el-table-column
          fixed="right"
          :label="t('preferences.spellchecker.customDictionary.options')"
          width="90"
        >
          <template #default="scope">
            <el-button
              type="text"
              size="small"
              :title="t('preferences.spellchecker.customDictionary.delete')"
              @click="handleDeleteClick(scope.row)"
            >
              <Delete
                width="16"
                height="16"
              />
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import log from 'electron-log'
import { usePreferencesStore } from '@/store/preferences'
import type { PreferencesState } from '@/store/preferences'
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'
import Compound from '../common/compound/index.vue'
import CurSelect from '../common/select/index.vue'
import Bool from '../common/bool/index.vue'
import { isMac as checkIsOsx } from '@/util'
import { SpellChecker } from '@/spellchecker'
import { getLanguageName } from '@/spellchecker/languageMap'
import notice from '@/services/notification'
import { useI18n } from 'vue-i18n'
import { Delete } from '@element-plus/icons-vue'
import type { PrefSelectOption } from '../common/types'
import { checkDictionaryWord, type DictionaryWordProblem } from 'common/dictionaryWord'

interface CustomDictionaryWord {
  word: string
}

const { t } = useI18n()
const isOsx = checkIsOsx
const availableDictionaries = ref<PrefSelectOption<string>[]>([])
const wordsInCustomDictionary = ref<CustomDictionaryWord[]>([])
const newWord = ref('')
const addWordError = ref('')

const preferenceStore = usePreferencesStore()

const {
  spellcheckerEnabled,
  spellcheckerNoUnderline,
  spellcheckerLanguage,
  autoCorrectEnabled,
  wordCompletionEnabled
} = storeToRefs(preferenceStore)

let stopWatchingDictionary: (() => void) | null = null

onMounted(async () => {
  if (isOsx) {
    return
  }

  availableDictionaries.value = await getAvailableDictionaries()

  loadCustomDictionary()
  stopWatchingDictionary = window.electron.ipcRenderer.on(
    'mt::spellchecker-dictionary-changed',
    loadCustomDictionary
  )
})

onBeforeUnmount(() => stopWatchingDictionary?.())

const loadCustomDictionary = (): void => {
  window.electron.ipcRenderer
    .invoke('mt::spellchecker-get-custom-dictionary-words')
    .then((words) => {
      wordsInCustomDictionary.value = words.map((word) => {
        return { word }
      })
    })
}

const getAvailableDictionaries = async (): Promise<PrefSelectOption<string>[]> => {
  const dictionaries = await SpellChecker.getAvailableDictionaries()

  return dictionaries.map((selectedItem) => {
    return {
      value: selectedItem,
      label: getLanguageName(selectedItem) ?? selectedItem
    }
  })
}

const handleSpellcheckerLanguage = async (languageCode: string | number | boolean): Promise<void> => {
  onSelectChange('spellcheckerLanguage', languageCode)

  await window.electron.ipcRenderer.invoke(
    'mt::spellchecker-switch-language',
    String(languageCode)
  )
}

const handleSpellcheckerEnabled = (isEnabled: boolean): void => {
  onSelectChange('spellcheckerEnabled', isEnabled)
}

const onSelectChange = (type: keyof PreferencesState, value: unknown): void => {
  preferenceStore.SET_SINGLE_PREFERENCE({ type, value })
}

// No-op handler for the disabled "auto-detect language" toggle. The control
// is permanently disabled, so the callback is never invoked, but the typed
// bool component requires `onChange` to be present.
const noop = (): void => {}

const ADD_WORD_PROBLEM_KEYS: Record<Exclude<DictionaryWordProblem, 'empty'>, string> = {
  spaces: 'preferences.spellchecker.customDictionary.singleWordOnly',
  tooLong: 'preferences.spellchecker.customDictionary.wordTooLong',
  duplicate: 'preferences.spellchecker.customDictionary.alreadyAdded'
}

const handleAddWord = async (): Promise<void> => {
  const check = checkDictionaryWord(
    newWord.value,
    wordsInCustomDictionary.value.map((item) => item.word)
  )
  if (!check.ok) {
    addWordError.value =
      check.problem === 'empty' ? '' : t(ADD_WORD_PROBLEM_KEYS[check.problem], { word: newWord.value.trim() })
    return
  }
  try {
    const added = await window.electron.ipcRenderer.invoke('mt::spellchecker-add-word', check.word)
    if (!added) {
      addWordError.value = t('spellchecker.failedToAddWord')
      return
    }
    newWord.value = ''
    addWordError.value = ''
    // Main broadcasts `mt::spellchecker-dictionary-changed`, but a word that
    // was only ignored for this session is kept without a broadcast.
    loadCustomDictionary()
  } catch (error) {
    log.error(error)
    addWordError.value = t('spellchecker.failedToAddWord')
  }
}

const handleDeleteClick = (selectedItem: CustomDictionaryWord): void => {
  if (selectedItem && typeof selectedItem.word === 'string') {
    window.electron.ipcRenderer
      .invoke('mt::spellchecker-remove-word', selectedItem.word)
      .then((result) => {
        // The IPC contract types `ret` as void, but the main handler returns
        // a boolean indicating success. Coerce to boolean for the branch.
        const success = result as unknown as boolean
        if (success) {
          wordsInCustomDictionary.value = wordsInCustomDictionary.value.filter(
            (item) => item.word !== selectedItem.word
          )
        } else {
          notice.notify({
            title: t('spellchecker.failedToRemoveWord'),
            type: 'error',
            message: t('spellchecker.unexpectedError')
          })
        }
      })
      .catch((error) => log.error(error))
  }
}
</script>

<style scoped>
.add-word {
  display: flex;
  gap: 8px;
  max-width: 420px;
  margin: 12px 0 8px;
}
.add-word-error {
  margin-bottom: 8px;
  color: var(--deleteColor);
  font-size: 13px;
}
.pref-spellchecker {
  & div.description {
    margin-top: 10px;
    margin-bottom: 2px;
    color: var(--editorColor);
    font-size: 14px;
  }
}
.el-table,
.el-table__expanded-cell {
  background: var(--editorBgColor);
}
.el-table button {
  padding: 1px 2px;
  margin: 5px 10px;
  color: var(--themeColor);
  background: none;
  border: none;
}
.el-table button:hover,
.el-table button:active {
  opacity: 0.9;
  background: none;
  border: none;
}
</style>
<style>
.pref-spellchecker .el-table table {
  margin: 0;
  border: none;
}
.pref-spellchecker .el-table th,
.pref-spellchecker .el-table tr {
  background: var(--editorBgColor);
}
/* Element Plus colours table cells with its own grey --el-text-color-regular,
   which the app never themes, so the custom-dictionary words rendered as
   low-contrast grey on every theme. Use the theme's editor text colour. */
.pref-spellchecker .el-table,
.pref-spellchecker .el-table th.el-table__cell,
.pref-spellchecker .el-table td.el-table__cell {
  color: var(--editorColor);
}
.pref-spellchecker .el-table th.el-table__cell.is-leaf,
.pref-spellchecker .el-table th,
.pref-spellchecker .el-table td {
  border: none;
}
.pref-spellchecker .el-table th.el-table__cell.is-leaf:last-child,
.pref-spellchecker .el-table th:last-child,
.pref-spellchecker .el-table td:last-child {
  border-right: 1px solid var(--tableBorderColor);
}
.pref-spellchecker .el-table--border::after,
.pref-spellchecker .el-table--group::after,
.pref-spellchecker .el-table::before,
.pref-spellchecker .el-table__fixed-right::before,
.pref-spellchecker .el-table__fixed::before {
  background: var(--tableBorderColor);
}
/* Theme Element Plus's table colour variables so the active theme is honoured
   instead of EP's light defaults: the hovered row (--el-fill-color-light, a
   near-white bar that hides the text) and the header background
   (--el-fill-color-blank / white, which left the fixed "Options" column header
   a white block on dark themes). */
.pref-spellchecker .el-table {
  --el-table-row-hover-bg-color: var(--selectionColor);
  --el-table-header-bg-color: var(--editorBgColor);
}
.pref-spellchecker .el-table .el-table__cell {
  padding: 2px 0;
  margin: 4px 6px;
}

.pref-spellchecker li.el-select-dropdown__item {
  color: var(--editorColor);
  height: 30px;
}
.pref-spellchecker div.el-select-dropdown {
  background: var(--floatBgColor);
  border-color: var(--floatBorderColor);
  & .popper__arrow {
    display: none;
  }
}
.pref-spellchecker input.el-input__inner {
  height: 30px;
  background: transparent;
  color: var(--editorColor);
  border-color: var(--editorColor10);
}
.pref-spellchecker .el-input__icon,
.pref-spellchecker .el-input__inner {
  line-height: 30px;
}
/* The rules above style the language select's inner input; the add-word box
   already has el-input's own border, so it must not get a second one. */
.pref-spellchecker .add-word input.el-input__inner {
  height: 100%;
  border: none;
}
</style>
