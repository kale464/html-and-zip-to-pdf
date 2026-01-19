<template>
  <!--
    Theme toggle button component.
    - Accessible with `aria-pressed` indicating current state.
    - Emits 'toggle' when clicked to let parent change theme.
    - Title updates dynamically for screen readers and tooltips.
  -->
  <button
    class="theme-toggle"
    :aria-pressed="isDark"
    @click="$emit('toggle')"
    :title="isDark ? 'Switch to light' : 'Switch to dark'"
  >
    <!-- Icon changes based on theme -->
    <span v-if="isDark">🌙</span>
    <span v-else>☀️</span>
  </button>
</template>

<script setup lang="ts">
  /**
   * Props:
   * - isDark: boolean indicating if dark theme is active
   */
  const props = defineProps<{ isDark: boolean }>()
</script>
