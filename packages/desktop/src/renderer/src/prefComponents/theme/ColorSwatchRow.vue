<template>
  <div class="swatch-row">
    <span class="swatch-label">{{ label }}</span>
    <div
      class="swatches"
      role="radiogroup"
      :aria-label="label"
    >
      <button
        type="button"
        class="swatch swatch-default"
        role="radio"
        :aria-checked="!value"
        :class="{ selected: !value }"
        :disabled="disabled"
        @click="onChange(undefined)"
      >
        {{ defaultLabel }}
      </button>
      <button
        v-for="color of colors"
        :key="color"
        type="button"
        class="swatch"
        role="radio"
        :aria-checked="value === color"
        :aria-label="color"
        :title="color"
        :class="{ selected: value === color }"
        :style="{ background: color }"
        :disabled="disabled"
        @click="onChange(color)"
      />
      <label
        class="swatch swatch-custom"
        :class="{ selected: isCustom, disabled }"
        :title="customLabel"
        :style="isCustom ? { background: value } : undefined"
      >
        <span v-if="!isCustom">+</span>
        <input
          type="color"
          :aria-label="customLabel"
          :value="value || '#888888'"
          :disabled="disabled"
          @change="onChange(($event.target as HTMLInputElement).value)"
        >
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  label: string
  colors: readonly string[]
  value?: string
  defaultLabel: string
  customLabel: string
  disabled?: boolean
  onChange: (color: string | undefined) => void
}>()

const isCustom = computed(() => !!props.value && !props.colors.includes(props.value))
</script>

<style scoped>
.swatch-row {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  font-size: 14px;
  color: var(--editorColor);
}
.swatches {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.swatch {
  position: relative;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid var(--editorColor30);
  cursor: pointer;
  box-sizing: border-box;
}
.swatch.selected {
  outline: 2px solid var(--themeColor);
  outline-offset: 2px;
}
.swatch:focus-visible {
  outline: 2px solid var(--themeColor);
  outline-offset: 2px;
}
.swatch:disabled,
.swatch.disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.swatch-default {
  width: auto;
  padding: 0 10px;
  border-radius: 12px;
  background: var(--inputBgColor);
  color: var(--editorColor);
  font-size: 12px;
}
.swatch-custom {
  display: grid;
  place-items: center;
  background: var(--inputBgColor);
  color: var(--editorColor60);
  font-size: 16px;
  line-height: 1;
}
.swatch-custom input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: inherit;
}
</style>
