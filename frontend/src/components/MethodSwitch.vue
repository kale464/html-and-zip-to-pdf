<template>
  <!--
    Method switch component for selecting input type: editor or ZIP upload.
    - Uses ARIA roles for accessibility: role="tablist" on container, role="tab" on buttons.
    - Each button indicates selection with aria-pressed and aria-selected.
    - Keyboard support via Enter key.
  -->
  <div class="method-switch" role="tablist" aria-label="Choose input method">
    <!-- Editor button -->
    <button
      :class="['method-btn', current === 'editor' ? 'active' : '']"
      @click="select('editor')"
      @keydown.enter.prevent="select('editor')"
      :aria-pressed="current === 'editor'"
      role="tab"
      :aria-selected="current === 'editor'"
      tabindex="0"
    >
      Editor
    </button>

    <!-- Upload ZIP button -->
    <button
      :class="['method-btn', current === 'zip' ? 'active' : '']"
      @click="select('zip')"
      @keydown.enter.prevent="select('zip')"
      :aria-pressed="current === 'zip'"
      role="tab"
      :aria-selected="current === 'zip'"
      tabindex="0"
    >
      Upload ZIP
    </button>
  </div>
</template>

<script setup lang="ts">
  /**
   * Props:
   * - modelValue: the current selected method ('editor' or 'zip')
   *
   * Emits:
   * - 'update:modelValue' with the new selected method
   */

  import { computed } from 'vue'

  // Props definition
  const props = defineProps<{ modelValue: 'editor' | 'zip' }>()
  // Emit events to parent
  const emit = defineEmits<{
    (e: 'update:modelValue', v: 'editor' | 'zip'): void
  }>()

  // Computed property to sync v-model with parent
  const current = computed({
    get: () => props.modelValue,
    set: (v: 'editor' | 'zip') => emit('update:modelValue', v)
  })

  /**
   * Update the current selection
   * @param value - the method to select ('editor' or 'zip')
   */
  function select(value: 'editor' | 'zip') {
    if (value !== current.value) current.value = value
  }
</script>
