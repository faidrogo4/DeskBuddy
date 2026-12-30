<template>
  <svg
    :viewBox="`0 ${-top} ${species.width} ${species.height + top}`"
    :width="species.width * scale"
    :height="(species.height + top) * scale"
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
    /** Screen px per sprite pixel. */
    scale?: number
    /** Rows above the grid to leave room for, so a hat isn't cut off. */
    top?: number
  }>(),
  { scale: 5, top: 0 }
)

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
