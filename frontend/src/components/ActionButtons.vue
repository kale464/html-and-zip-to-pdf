<template>
  <!--
    Action buttons for generating, previewing, copying, and clearing PDFs.
    - Behavior changes depending on input method ('editor' vs 'zip').
    - Buttons are disabled appropriately based on state (generating, previewing, or missing ZIP).
  -->
  <div class="actions">
    <!-- Generate PDF button for HTML editor -->
    <button v-if="method === 'editor'" class="btn btn-primary" :disabled="generating || !hasContent || isContentTooLarge" @click="$emit('generate')">
      <span v-if="generating">Generating...</span>
      <span v-else>Generate PDF</span>
    </button>

    <!-- Upload ZIP and generate PDF button for ZIP method -->
    <button v-if="method === 'zip'" class="btn btn-primary" :disabled="generating || !hasZip || isZipTooLarge" @click="$emit('upload-zip')">
      <span v-if="generating">Generating...</span>
      <span v-else>Upload ZIP & Generate</span>
    </button>

    <!-- Preview PDF button (works for both methods) -->
    <button class="btn btn-outline" :disabled="generating || previewing || (method === 'zip' && !hasZip) || (method === 'zip' && isZipTooLarge) ||
    (method === 'editor' && !hasContent) || (method === 'editor' && isContentTooLarge)" @click="$emit('preview')" title="Preview PDF">
      <span v-if="previewing">Previewing...</span>
      <span v-else>Preview</span>
    </button>

    <!-- Copy HTML button (only for editor mode) -->
    <button v-if="method === 'editor'" class="btn btn-success" :disabled="!hasContent || isContentTooLarge" @click="$emit('copy-html')">
      {{ copyLabel }}
    </button>

    <!-- Clear button (available for both modes) -->
    <button class="btn btn-ghost" @click="$emit('clear')">
      Clear
    </button>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'

  /**
   * Props:
   * - method: current input mode ('editor' or 'zip')
   * - generating: whether PDF generation is in progress
   * - previewing: whether preview is in progress
   * - hasZip: whether a ZIP file is currently loaded (for zip method)
   * - htmlContent: the current HTML content string from the editor
   * - copyLabel: label for copy button (e.g., 'Copy HTML' or 'Copied!')
   */
  const props = defineProps<{
    method: 'editor' | 'zip'
    generating: boolean
    previewing: boolean
    hasZip: boolean
    htmlContent?: string
    copyLabel: string
    zipSize: number
    htmlMax: number
    zipMax: number
  }>()
  
  // Reactive computed flag that indicates if the editor has non-whitespace content.
  const hasContent = computed(() => {
    const s = props.htmlContent ?? ''
    return s.trim().length > 0
  })
  
  // Reactive computed flag that indicates if the editor has too much content.
  const isContentTooLarge = computed(() => {
    const s = props.htmlContent ?? ''
    return s.length > props.htmlMax
  })

  // Reactive computed flag that indicates if the zip chosen is too large.  
  const isZipTooLarge = computed(() => {
    return props.zipSize > props.zipMax
  })
</script>
