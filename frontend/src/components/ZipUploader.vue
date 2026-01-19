<template>
  <div>
    <!-- Label for accessibility -->
    <label for="zip-uploader" class="label">Upload ZIP</label>

    <!-- Dropzone / click area for ZIP upload -->
    <div
      class="zip-uploader"
      @click="openPicker"
      @dragover.prevent
      @drop.prevent="onDrop"
    >
      <!-- Hidden file input bound to ref for programmatic click -->
      <input
        id="zip-uploader"
        ref="inputRef"
        class="file-input-hidden"
        type="file"
        accept=".zip,application/zip"
        @change="onChange"
      />

      <!-- Visual drop area -->
      <div class="zip-drop-area" role="button" aria-label="Select or drop a ZIP file">
        <div class="zip-cta">Select ZIP</div>
        <div class="zip-info">
          <div v-if="name">{{ name }}</div>
          <div v-else class="muted">No file selected</div>
        </div>
      </div>
    </div>

    <!-- Guidance for user about supported ZIP content -->
    <div class="muted small">
      ZIP may include images (png, jpg, webp...), CSS and subfolders. At least one html file is required.
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ref } from 'vue'

  /**
   * Props:
   * - file: currently selected ZIP file (can be null)
   * - name: name of the selected ZIP file
   */
  const props = defineProps<{ file: File | null, name: string }>()

  /**
   * Emits:
   * - 'update:file': updates the parent with the selected File
   * - 'update:name': updates the parent with the filename
   */
  const emit = defineEmits(['update:file', 'update:name'])

  // Reference to the hidden file input for programmatic click
  const inputRef = ref<HTMLInputElement | null>(null)

  /**
   * Opens the native file picker by clicking the hidden input
   */
  function openPicker() {
    inputRef.value?.click()
  }

  /**
   * Handler for file input change
   * Validates that the selected file is a .zip
   * Emits the file and name to parent
   */
  function onChange(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input?.files?.[0] ?? null

    if (!file) {
      emit('update:file', null)
      emit('update:name', '')
      return
    }

    // Validate extension
    if (!file.name.toLowerCase().endsWith('.zip')) {
      emit('update:file', null)
      emit('update:name', '')
      input.value = ''
      return
    }

    // Emit valid file and name
    emit('update:file', file)
    emit('update:name', file.name)
  }

  /**
   * Handler for drag-and-drop
   * Only accepts the first file and ensures it's a .zip
   */
  function onDrop(e: DragEvent) {
    if (!e.dataTransfer?.files?.length) return

    const f = e.dataTransfer.files[0]
    if (!f || !f.name.toLowerCase().endsWith('.zip')) return

    emit('update:file', f)
    emit('update:name', f.name)
  }
</script>
