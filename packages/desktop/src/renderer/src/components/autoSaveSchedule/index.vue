<template>
  <div class="auto-save-schedule-dialog">
    <el-dialog
      v-model="visible"
      :show-close="false"
      :modal="true"
      custom-class="ag-dialog-table"
      width="440px"
    >
      <h3>{{ t('autoSaveSchedule.title') }}</h3>
      <div class="filename">
        {{ filename }}
      </div>

      <div class="row">
        <el-switch
          v-model="enabled"
          :active-text="t('autoSaveSchedule.enable')"
        />
      </div>

      <template v-if="enabled">
        <div class="row">
          <el-radio-group
            v-model="kind"
            size="small"
          >
            <el-radio-button value="interval">
              {{ t('autoSaveSchedule.kind.interval') }}
            </el-radio-button>
            <el-radio-button value="daily">
              {{ t('autoSaveSchedule.kind.daily') }}
            </el-radio-button>
            <el-radio-button value="weekly">
              {{ t('autoSaveSchedule.kind.weekly') }}
            </el-radio-button>
          </el-radio-group>
        </div>

        <div
          v-if="kind === 'interval'"
          class="row inline"
        >
          <span>{{ t('autoSaveSchedule.every') }}</span>
          <el-input-number
            v-model="minutes"
            size="small"
            controls-position="right"
            :min="MIN_INTERVAL_MINUTES"
            :max="MAX_INTERVAL_MINUTES"
            :step="1"
            step-strictly
          />
          <span>{{ t('autoSaveSchedule.minutes') }}</span>
        </div>

        <template v-else>
          <div
            v-if="kind === 'weekly'"
            class="row"
          >
            <el-checkbox-group
              v-model="days"
              size="small"
            >
              <el-checkbox-button
                v-for="day in weekdays"
                :key="day.value"
                :value="day.value"
              >
                {{ day.label }}
              </el-checkbox-button>
            </el-checkbox-group>
          </div>
          <div class="row inline">
            <span>{{ t('autoSaveSchedule.at') }}</span>
            <el-time-picker
              v-model="time"
              size="small"
              format="HH:mm"
              value-format="HH:mm"
              :clearable="false"
            />
          </div>
        </template>

        <div class="hint">
          <template v-if="nextRunLabel">
            {{ t('autoSaveSchedule.nextRun', { time: nextRunLabel }) }}
          </template>
          <template v-else>
            {{ t('autoSaveSchedule.pickDay') }}
          </template>
        </div>
        <div class="hint">
          {{ t('autoSaveSchedule.onlyWhenChanged') }}
        </div>
      </template>

      <div class="button-controls">
        <button
          class="button-secondary"
          @click="visible = false"
        >
          {{ t('autoSaveSchedule.cancel') }}
        </button>
        <button
          class="button-primary"
          :disabled="enabled && !draft"
          @click="confirm"
        >
          {{ t('autoSaveSchedule.save') }}
        </button>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import bus from '@/bus'
import { useEditorStore } from '@/store/editor'
import { usePreferencesStore } from '@/store/preferences'
import { refreshAutoSaveScheduler } from '@/services/autoSaveScheduler'
import {
  MAX_INTERVAL_MINUTES,
  MIN_INTERVAL_MINUTES,
  isValidSchedule,
  nextRunAfter,
  type AutoSaveSchedule
} from '@/util/autoSaveSchedule'
import { formatScheduleTime } from './format'

type Kind = AutoSaveSchedule['kind']

const { t, locale } = useI18n()
const editorStore = useEditorStore()
const preferencesStore = usePreferencesStore()

const visible = ref(false)
const pathname = ref('')
const enabled = ref(false)
const kind = ref<Kind>('interval')
const minutes = ref(10)
const time = ref('09:00')
// Monday–Friday is the most common weekly pick, so it's the starting point.
const days = ref<number[]>([1, 2, 3, 4, 5])

const filename = computed(() => window.path.basename(pathname.value))

// Monday-first, labelled in the UI language. 2024-01-07 was a Sunday.
const weekdays = computed(() => {
  const formatter = new Intl.DateTimeFormat(locale.value, { weekday: 'short' })
  return [1, 2, 3, 4, 5, 6, 0].map((value) => ({
    value,
    label: formatter.format(new Date(2024, 0, 7 + value))
  }))
})

const draft = computed<AutoSaveSchedule | null>(() => {
  const candidate: AutoSaveSchedule =
    kind.value === 'interval'
      ? { kind: 'interval', minutes: minutes.value }
      : kind.value === 'daily'
        ? { kind: 'daily', time: time.value }
        : { kind: 'weekly', days: [...days.value].sort(), time: time.value }
  return isValidSchedule(candidate) ? candidate : null
})

const nextRunLabel = computed(() => {
  if (!draft.value) return ''
  const next = nextRunAfter(draft.value, new Date())
  return next ? formatScheduleTime(next, locale.value) : ''
})

const open = (tabId: unknown) => {
  const tab = editorStore.tabs.find((item) => item.id === tabId)
  if (!tab?.pathname) return

  pathname.value = tab.pathname
  const existing = preferencesStore.autoSaveSchedules?.[tab.pathname]
  enabled.value = isValidSchedule(existing)
  if (isValidSchedule(existing)) {
    kind.value = existing.kind
    if (existing.kind === 'interval') minutes.value = existing.minutes
    if (existing.kind !== 'interval') time.value = existing.time
    if (existing.kind === 'weekly') days.value = [...existing.days]
  }
  visible.value = true
}

const confirm = () => {
  if (enabled.value && !draft.value) return
  preferencesStore.SET_AUTO_SAVE_SCHEDULE(pathname.value, enabled.value ? draft.value : null)
  refreshAutoSaveScheduler()
  visible.value = false
}

onMounted(() => {
  bus.on('TABS::auto-save-schedule', open)
})

onBeforeUnmount(() => {
  bus.off('TABS::auto-save-schedule', open)
})
</script>

<style scoped>
.auto-save-schedule-dialog {
  user-select: none;
}
h3 {
  margin: 0 0 4px 0;
}
.filename {
  margin-bottom: 16px;
  color: var(--editorColor50);
  font-size: 13px;
  word-break: break-all;
}
.row {
  margin-bottom: 14px;
}
.row.inline {
  display: flex;
  align-items: center;
  gap: 8px;
}
.hint {
  font-size: 12px;
  color: var(--editorColor50);
  margin-bottom: 4px;
}
.button-controls {
  margin-top: 18px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.button-controls button {
  font-size: 14px;
}
.button-controls button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>

<style>
.auto-save-schedule-dialog .el-dialog__body {
  padding: 0 20px 20px 20px;
}
</style>
