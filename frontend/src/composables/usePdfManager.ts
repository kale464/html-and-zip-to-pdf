import { onMounted, onUnmounted, computed, ref, type Ref } from 'vue'
import { usePdfGeneration } from './usePdfGeneration'
import { usePdfReview } from './usePdfReview'
import { useTheme } from './useTheme'
import { useEditorState } from './useEditorState'
import { useZipState } from './useZipState'
import { usePreviewController } from './usePreviewController'

/**
 * High-level composable that composes editor, zip and preview controllers.
 *
 * Responsibilities:
 * - Compose smaller composables into the public app state
 * - Provide convenience functions for generation/download
 * - Keep a minimal localError slot for UI messaging
 *
 * Public API is intentionally compatible with the previous implementation so
 * existing components don't need to change.
 */
export function usePdfManager(previewContainer: Ref<HTMLDivElement | null>) {
  // configuration constants
  const HTML_MAX_CHARS = 50_000_000
  const MAX_ZIP_BYTES = 50_000_000

  // high-level UI state
  const filename = ref('document.pdf')
  const method = ref<'editor' | 'zip'>('editor')
  const localError = ref('')
  const progress = ref(0)
  const isFullscreen = ref(false)

  // editor state (html, copy)
  const {
    htmlContent,
    copyLabel,
    copyHtml,
    onHtmlDropFile,
    validateHtml,
    clearEditor,
  } = useEditorState(undefined, HTML_MAX_CHARS)

  // zip state
  const {
    zipFile,
    zipName,
    validateZip,
    clearZip,
  } = useZipState(MAX_ZIP_BYTES)

  // underlying PDF generation and rendering utilities
  const { generating, generateFromHtml, generateFromZip, downloadBlob } = usePdfGeneration()
  const { renderFromBlob, clearPreview: clearPreviewComposable } = usePdfReview(previewContainer)

  // theme management
  const { setupTheme, isDark, toggleTheme } = useTheme()
  setupTheme()

  // preview controller (debounce, abort, iframe fallback)
  // rename the inner functions so we can wrap them with progress-aware versions
  const {
    previewing,
    previewMessage,
    previewError,
    scheduleGeneratePreview: scheduleGeneratePreviewInner,
    generatePreview: generatePreviewInner,
    clearPreview: clearPreviewController,
  } = usePreviewController({
    previewContainer,
    method,
    htmlContent,
    zipFile,
    generateFromHtml,
    generateFromZip,
    renderFromBlob,
  })

  // local timers for simulated progress
  let genProgressInterval: ReturnType<typeof setInterval> | null = null
  let scheduleTimer: ReturnType<typeof setTimeout> | null = null

  /**
   * Normalize filename for download:
   * - ensure .pdf extension
   * - replace illegal characters
   */
  function normalizeFilename(name?: string) {
    let n = name?.trim() || 'document.pdf'
    if (!n.toLowerCase().endsWith('.pdf')) n = `${n}.pdf`
    n = n.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    return n
  }

  /**
   * Activates or deactivates fullscreen on the html editor
   */
  function toggleFullscreen() {
    isFullscreen.value = !isFullscreen.value
  }

  /**
   * Helper to start a simulated progress interval.
   * - increments up to maxTarget (default 90)
   * - returns a function to stop & finalize
   */
  function startSimulatedProgress(maxTarget = 90, step = 5, intervalMs = 100) {
    if (genProgressInterval) {
      clearInterval(genProgressInterval)
      genProgressInterval = null
    }
    progress.value = 0

    genProgressInterval = setInterval(() => {
      // increment towards maxTarget but not beyond
      if (progress.value < maxTarget) {
        progress.value = Math.min(maxTarget, progress.value + step)
      }
    }, intervalMs)

    return () => {
      if (genProgressInterval) {
        clearInterval(genProgressInterval)
        genProgressInterval = null
      }
    }
  }

  /**
   * Trigger PDF generation for HTML editor and download the result.
   * Simulate a progress until the real result arrives.
   */
  async function handleGeneratePdfWithProgress() {
    localError.value = ''
    progress.value = 0
    try {
      validateHtml(htmlContent.value)

      const stop = startSimulatedProgress(92, 5, 100)

      const blob = await generateFromHtml(htmlContent.value)
      // stop simulated interval and mark 100%
      stop()
      progress.value = 100

      downloadBlob(blob, normalizeFilename(filename.value))

      // reset progress after short delay so UI can show 100% briefly
      setTimeout(() => (progress.value = 0), 500)
    } catch (err) {
      localError.value = err instanceof Error ? err.message : String(err)
      // ensure cleanup on error
      if (genProgressInterval) {
        clearInterval(genProgressInterval)
        genProgressInterval = null
      }
      progress.value = 0
    }
  }

  /**
   * Trigger PDF generation for uploaded ZIP and download the result.
   * Simulate progress as above.
   */
  async function handleUploadZipWithProgress() {
    localError.value = ''
    progress.value = 0
    try {
      if (!zipFile.value) throw new Error('Please select a ZIP file first')
      validateZip(zipFile.value)

      const stop = startSimulatedProgress(92, 5, 100)

      const blob = await generateFromZip(zipFile.value)
      stop()
      progress.value = 100

      downloadBlob(blob, normalizeFilename(filename.value))
      setTimeout(() => (progress.value = 0), 500)
    } catch (err) {
      localError.value = err instanceof Error ? err.message : String(err)
      if (genProgressInterval) {
        clearInterval(genProgressInterval)
        genProgressInterval = null
      }
      progress.value = 0
    }
  }

  /**
   * Preview wrapper that shows simulated progress during preview generation and rendering.
   *
   * We *simulate* progress because the backend does not provide incremental progress.
   * The wrapper:
   * - starts a simulated progress interval
   * - calls the inner generatePreview (which performs fetch + render)
   * - on success, sets progress to 100 briefly, then resets
   * - on abort/error, ensures the progress is reset and interval cleared
   */
  async function generatePreviewWithProgress() {
    localError.value = ''
    // If a preview is already in progress, we still start/refresh the progress simulation
    progress.value = 0
    const stop = startSimulatedProgress(85, 4, 120)

    try {
      // Call the real preview logic (handles abort internally)
      await generatePreviewInner()
      // Rendering completed (either via PDF.js or iframe fallback)
      stop()
      progress.value = 100
      // keep 100% visible briefly then reset
      setTimeout(() => (progress.value = 0), 500)
    } catch (err) {
      // Abort shouldn't be considered an error message to the user
      if ((err as any)?.name === 'AbortError') {
        // simply reset progress
        if (genProgressInterval) {
          clearInterval(genProgressInterval)
          genProgressInterval = null
        }
        progress.value = 0
        return
      }
      // show error and cleanup
      localError.value = err instanceof Error ? err.message : String(err)
      if (genProgressInterval) {
        clearInterval(genProgressInterval)
        genProgressInterval = null
      }
      progress.value = 0
      // rethrow so upstream (if any) can react
      throw err
    }
  }

  /**
   * Debounced schedule wrapper that triggers our progress-aware preview.
   * This replaces usage of the controller's own schedule function so the progress
   * simulation is active even for debounced/autotriggered previews.
   */
  function scheduleGeneratePreview(delay = 200) {
    if (scheduleTimer) clearTimeout(scheduleTimer)
    scheduleTimer = setTimeout(() => {
      void generatePreviewWithProgress()
    }, delay)
  }

  /**
   * Clear editor or zip depending on current method.
   * Also clears preview and resets progress.
   */
  function clearEditorOrZip() {
    if (method.value === 'editor') {
      clearEditor()
    } else {
      clearZip()
    }
    // clear preview both in PDF.js and DOM fallback
    clearPreviewController()
    clearPreviewComposable()

    // clear any progress timers and reset progress
    if (genProgressInterval) {
      clearInterval(genProgressInterval)
      genProgressInterval = null
    }
    progress.value = 0
  }

  /**
   * Clear only the preview (keeps editor/zip content).
   * Also reset progress.
   */
  function clearPreviewAll() {
    clearPreviewController()
    clearPreviewComposable()
    if (genProgressInterval) {
      clearInterval(genProgressInterval)
      genProgressInterval = null
    }
    progress.value = 0
  }

  // Display the current HTML character count, the maximum allowed,
  // and the percentage of the limit used (rounded to 3 decimals)
  const htmlLengthDisplay = computed(() => {
    const len = htmlContent.value.length
    const percentageRaw = (len / HTML_MAX_CHARS) * 100
    const percentage = Math.round(percentageRaw * 1000) / 1000
    return `${len.toLocaleString()} / ${HTML_MAX_CHARS.toLocaleString()} chars (${percentage}%)`
  })

  // Display the current ZIP file size, the maximum allowed,
  // and the percentage of the limit used (rounded to 3 decimals)
  const zipSizeDisplay = computed(() => {
    if (!zipFile.value) {
      return `0 / ${MAX_ZIP_BYTES.toLocaleString()} bytes (0%)`
    }
    const size = zipFile.value.size
    const percentageRaw = (size / MAX_ZIP_BYTES) * 100
    const percentage = Math.round(percentageRaw * 1000) / 1000
    return `${size.toLocaleString()} / ${MAX_ZIP_BYTES.toLocaleString()} bytes (${percentage}%)`
  })

  // Numeric ZIP size helper (used for progress bars or validation logic)
  const zipSize = computed(() => (zipFile.value ? zipFile.value.size : 0))

  // Warn when HTML content is close to the maximum allowed size (>= 90%)
  const htmlAlmostMax = computed(() => {
    return htmlContent.value.length >= HTML_MAX_CHARS * 0.9
  })

  // Warn when ZIP file size is close to the maximum allowed size (>= 90%)
  const zipAlmostMax = computed(() => {
    return zipFile.value && zipFile.value.size >= MAX_ZIP_BYTES * 0.9
  })

  // Expose max limits
  const htmlMax = HTML_MAX_CHARS
  const zipMax = MAX_ZIP_BYTES

  // Register global keyboard shortcuts on mount
  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
  })

  // Handle global keydown events
  function onKeyDown(e: KeyboardEvent) {
    // Exit fullscreen editor when the Escape key is pressed
    if (e.key === 'Escape' && isFullscreen.value) {
      isFullscreen.value = false
    }
  }

  // Expose the composed state and functions (keeps previous API).
  return {
    // editor
    htmlContent,
    copyLabel,
    copyHtml,
    onHtmlDropFile,

    // zip
    zipFile,
    zipName,
    clearEditorOrZip,

    // UI / theme
    filename,
    method,
    isDark,
    toggleTheme,

    // generation / preview
    generating,
    progress,
    handleGeneratePdf: handleGeneratePdfWithProgress,
    handleUploadZip: handleUploadZipWithProgress,
    generatePreview: generatePreviewWithProgress,
    scheduleGeneratePreview,
    clearPreview: clearPreviewAll,

    // preview state & messages (for binding)
    previewing,
    previewMessage,
    previewError,

    // error handling
    localError,

    // sizes / limits
    htmlLengthDisplay,
    zipSizeDisplay,
    zipSize,
    htmlAlmostMax,
    zipAlmostMax,
    htmlMax,
    zipMax,

    // fullscreen
    isFullscreen,
    toggleFullscreen,
  }
}
