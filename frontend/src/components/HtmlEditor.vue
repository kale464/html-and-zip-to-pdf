<template>
  <!--
    HTML editor component allowing user to paste or drop HTML files.
    - Uses a textarea with v-model for two-way binding.
    - Supports drag-and-drop of .html/.htm files.
    - Accessible via aria-label.
  -->
  <div>
    <label for="html-editor" class="label">HTML Editor</label>
    <textarea
      id="html-editor"
      class="editor"
      v-model="internal"
      placeholder="Paste HTML or drag HTML file here..."
      @dragover.prevent
      @drop.prevent="onDrop"
      aria-label="HTML editor"
    ></textarea>
  </div>
</template>

<script setup lang="ts">
  /**
   * Props:
   * - modelValue: the current HTML content (v-model from parent)
   *
   * Emits:
   * - 'update:modelValue': emits new HTML content whenever it changes
   * - 'drop-file': emits the text of a dropped HTML file
   */

  import { ref, watch, onMounted } from 'vue'

  // Props definition
  const props = defineProps<{ modelValue: string }>()
  // Emit events to parent
  const emit = defineEmits(['update:modelValue', 'drop-file'])

  // Local reactive copy
  const internal = ref('')

  // Initialize from local storage or props
  onMounted(() => {
    const saved = localStorage.getItem('draftHtml')
    if (saved !== null) {
      internal.value = saved
      emit('update:modelValue', saved)
    } else {
      internal.value = props.modelValue || ''
    }
  })

  /**
   * Watch for external changes to modelValue and update local copy
   */
  watch(() => props.modelValue, (v) => {
    internal.value = v
  })

  /**
   * Watch local internal value, emit changes to parent and stores in local storage
   */
  watch(internal, (v) => {
    emit('update:modelValue', v)
    localStorage.setItem('draftHtml', v)
  })

  /**
   * Handle dropped HTML files
   * @param e - DragEvent containing file(s)
   */
  function onDrop(e: DragEvent) {
    if (!e.dataTransfer) return

    const file = e.dataTransfer.files?.[0]
    if (!file) return

    // Only accept HTML/HTM files
    if (!file.name.toLowerCase().endsWith('.html') && !file.name.toLowerCase().endsWith('.htm')) return

    const reader = new FileReader()
    reader.onload = (ev) => {
      const txt = ev.target?.result as string
      internal.value = txt
      emit('drop-file', txt)
    }
    reader.readAsText(file)
  }
</script>
