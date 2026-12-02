<template>
  <Teleport to="body">
    <div
      ref="bubble"
      class="tab-group-editor"
      role="dialog"
      :aria-label="t('tabGroups.editGroup')"
      :style="{ left: `${position.x}px`, top: `${position.y}px` }"
      data-testid="tab-group-editor"
      @keydown.esc.stop="emit('close')"
      @keydown.enter.stop="emit('close')"
    >
      <input
        ref="nameInput"
        class="group-name"
        type="text"
        :value="group.name"
        :placeholder="t('tabGroups.namePlaceholder')"
        :aria-label="t('tabGroups.namePlaceholder')"
        data-testid="tab-group-name"
        @input="rename(($event.target as HTMLInputElement).value)"
      >
      <div
        class="group-colors"
        role="radiogroup"
        :aria-label="t('tabGroups.color')"
      >
        <button
          v-for="color of TAB_GROUP_COLORS"
          :key="color"
          type="button"
          class="group-color"
          role="radio"
          :aria-checked="group.color === color"
          :aria-label="t(`tabGroups.colors.${color}`)"
          :title="t(`tabGroups.colors.${color}`)"
          :class="{ selected: group.color === color }"
          :style="{ background: TAB_GROUP_HEX[color] }"
          @click="editorStore.UPDATE_TAB_GROUP({ id: group.id, color })"
        />
      </div>
      <div class="group-actions">
        <button
          type="button"
          @click="ungroup"
        >
          {{ t('tabGroups.ungroup') }}
        </button>
        <button
          type="button"
          @click="closeGroup"
        >
          {{ t('tabGroups.closeGroup') }}
        </button>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from '@/store/editor'
import { TAB_GROUP_COLORS, TAB_GROUP_HEX, type TabGroup } from '@/store/tabGroups'

const props = defineProps<{
  group: TabGroup
  /** Viewport rect of the group's chip; the bubble opens just below it. */
  anchor: DOMRect
}>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const editorStore = useEditorStore()
const bubble = ref<HTMLElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)

const BUBBLE_WIDTH = 260
const position = {
  x: Math.max(8, Math.min(props.anchor.left, window.innerWidth - BUBBLE_WIDTH - 8)),
  y: props.anchor.bottom + 6
}

const rename = (name: string): void => {
  editorStore.UPDATE_TAB_GROUP({ id: props.group.id, name })
}

const ungroup = (): void => {
  editorStore.UNGROUP_TABS(props.group.id)
  emit('close')
}

const closeGroup = (): void => {
  emit('close')
  editorStore.CLOSE_TAB_GROUP(props.group.id)
}

const onPointerDown = (event: PointerEvent): void => {
  if (bubble.value && !bubble.value.contains(event.target as Node)) emit('close')
}

onMounted(() => {
  nextTick(() => {
    nameInput.value?.focus()
    nameInput.value?.select()
  })
  // Capture phase: close before the click reaches whatever was clicked.
  document.addEventListener('pointerdown', onPointerDown, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown, true)
})
</script>

<style scoped>
.tab-group-editor {
  position: fixed;
  z-index: 3000;
  width: 260px;
  box-sizing: border-box;
  padding: 12px;
  display: grid;
  gap: 10px;
  background: var(--floatBgColor);
  color: var(--floatFontColor, var(--editorColor));
  border: 1px solid var(--floatBorderColor);
  border-radius: 8px;
  box-shadow: 0 8px 24px var(--floatShadow);
  font-size: 13px;
}
.group-name {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border: 1px solid var(--editorColor30);
  border-radius: 4px;
  background: var(--inputBgColor);
  color: var(--editorColor);
  font: inherit;
}
.group-name:focus {
  outline: none;
  border-color: var(--themeColor);
}
.group-colors {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.group-color {
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: 50%;
  cursor: pointer;
}
.group-color.selected,
.group-color:focus-visible {
  outline: 2px solid var(--editorColor);
  outline-offset: 2px;
}
.group-actions {
  display: flex;
  gap: 6px;
  border-top: 1px solid var(--editorColor10);
  padding-top: 8px;
}
.group-actions button {
  flex: 1;
  padding: 5px 8px;
  border: 1px solid var(--editorColor10);
  border-radius: 4px;
  background: var(--buttonBgColor, transparent);
  color: var(--editorColor);
  font: inherit;
  cursor: pointer;
}
.group-actions button:hover {
  background: var(--floatHoverColor);
}
</style>
