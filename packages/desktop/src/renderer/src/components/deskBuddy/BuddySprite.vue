<template>
  <svg
    :viewBox="`0 ${-top * unit} ${species.width} ${species.height + top * unit}`"
    :width="16 * scale"
    :height="(14 + top) * scale"
    shape-rendering="crispEdges"
    aria-hidden="true"
  >
    <path
      v-for="layer of layers"
      :key="layer.role"
      :d="layer.d"
      :fill="layer.fill"
    />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { paletteFor, toPaths, type PixelRole, type Pose, type Species } from './sprites'

// A still picture of a character in one pose, for Preferences.

const props = withDefaults(
  defineProps<{
    species: Species
    pose: Pose
    color: string
    /** Screen px per pixel of the original 16 × 14 grid; sharper characters use smaller pixels. */
    scale?: number
    /** Rows of the original grid to leave above it, so a hat isn't cut off. */
    top?: number
  }>(),
  { scale: 5, top: 0 }
)

/** Sprite pixels per pixel of the original grid. */
const unit = computed(() => props.species.width / 16)

const layers = computed(() => {
  const palette = paletteFor(props.color)
  const paths = toPaths(props.species.compose(props.pose))
  return (Object.keys(paths) as PixelRole[]).map((role) => ({
    role,
    d: paths[role]!,
    fill: palette[role]
  }))
})
</script>
