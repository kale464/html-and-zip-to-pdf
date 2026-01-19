import { ref, onBeforeUnmount, type Ref } from 'vue'

/**
 * Controls preview generation lifecycle, debounce, abort and iframe fallback.
 *
 * Responsibilities:
 * - Debounce preview requests
 * - Create and manage AbortController for fetches
 * - Call backend generation (either HTML or ZIP) through injected functions
 * - Render via injected renderFromBlob (PDF.js) and fallback to an iframe when rendering fails
 * - Maintain previewing state and preview error/message strings
 *
 * Inputs (via options):
 * - previewContainer: Ref<HTMLDivElement | null>
 * - method: Ref<'editor' | 'zip'>
 * - htmlContent: Ref<string>
 * - zipFile: Ref<File | null>
 * - generateFromHtml(html, { signal? }): Promise<Blob>
 * - generateFromZip(file, { signal? }): Promise<Blob>
 * - renderFromBlob(blob): Promise<void>    // PDF.js renderer
 *
 * Public contract:
 * - previewing: Ref<boolean>
 * - previewMessage: Ref<string>
 * - previewError: Ref<string>
 * - scheduleGeneratePreview(delay?): void
 * - generatePreview(): Promise<void>
 * - clearPreview(): void
 */
type Options = {
  previewContainer: Ref<HTMLDivElement | null>,
  method: Ref<'editor' | 'zip'>,
  htmlContent: Ref<string>,
  zipFile: Ref<File | null>,
  generateFromHtml: (html: string, opts?: { signal?: AbortSignal }) => Promise<Blob>,
  generateFromZip: (file: File, opts?: { signal?: AbortSignal }) => Promise<Blob>,
  renderFromBlob: (blob: Blob) => Promise<void>,
}

export function usePreviewController(options: Options) {
  const { previewContainer, method, htmlContent, zipFile, generateFromHtml, generateFromZip, renderFromBlob } = options

  const previewing = ref(false)
  const previewMessage = ref('')
  const previewError = ref('')

  let previewAbort: AbortController | null = null
  let previewDebounceTimer: ReturnType<typeof setTimeout> | null = null
  let lastPreviewUrl: string | null = null

  /**
   * Clear iframe fallback and revoke object URL if present.
   */
  function clearIframeFallback() {
    if (lastPreviewUrl) {
      try {
        URL.revokeObjectURL(lastPreviewUrl)
      } catch { /* ignore */ }
      lastPreviewUrl = null
    }
    if (previewContainer.value) previewContainer.value.innerHTML = ''
  }

  function clearPreviewDom() {
    clearIframeFallback()
    if (previewContainer.value) previewContainer.value.innerHTML = ''
  }

  /**
   * Cancel any ongoing preview request and clear timers/state.
   * Also calls the PDF.js clear if needed; that is the caller's responsibility
   * (but we clear the DOM fallback here).
   */
  function clearPreview() {
    previewError.value = ''
    previewMessage.value = ''
    previewAbort?.abort()
    previewAbort = null
    if (previewDebounceTimer) {
      clearTimeout(previewDebounceTimer)
      previewDebounceTimer = null
    }
    clearPreviewDom()
  }

  /**
   * Debounced schedule for generatePreview to avoid rapid requests.
   */
  function scheduleGeneratePreview(delay = 200) {
    if (previewDebounceTimer) clearTimeout(previewDebounceTimer)
    previewDebounceTimer = setTimeout(() => {
      void generatePreview()
    }, delay)
  }

  /**
   * Generate a preview:
   * - abort previous
   * - validate presence of source (caller should handle detailed validation)
   * - fetch Blob from backend
   * - try to render with PDF.js (renderFromBlob)
   * - if rendering fails, fallback to iframe using object URL
   */
  async function generatePreview() {
    // abort previous
    previewAbort?.abort()
    previewAbort = new AbortController()
    const signal = previewAbort.signal

    // basic presence checks (detailed size/format validation should be elsewhere)
    if ((method.value === 'editor' && !htmlContent.value.trim()) ||
        (method.value === 'zip' && !zipFile.value)) {
      previewError.value = method.value === 'editor' ? 'HTML content cannot be empty' : 'Please select a ZIP file first'
      return
    }

    previewMessage.value = 'Generating preview...'
    previewing.value = true
    previewError.value = ''

    // clear previous DOM
    clearPreviewDom()

    try {
      let blob: Blob
      if (method.value === 'editor') {
        blob = await generateFromHtml(htmlContent.value, { signal })
      } else {
        // zipFile is non-null because we checked above
        blob = await generateFromZip(zipFile.value!, { signal })
      }

      previewMessage.value = 'Rendering preview...'

      try {
        // Primary renderer (PDF.js)
        await renderFromBlob(blob)
      } catch (pdfjsErr) {
        // Fallback to iframe-based preview
        if (!previewContainer.value) throw new Error('Preview container not available for fallback')
        const url = URL.createObjectURL(blob)
        lastPreviewUrl = url
        clearPreviewDom()
        const ifr = document.createElement('iframe')
        ifr.src = url
        ifr.style.width = '100%'
        ifr.style.height = `${Math.max(400, previewContainer.value.clientHeight || 400)}px`
        ifr.setAttribute('sandbox', 'allow-same-origin')
        ifr.setAttribute('frameborder', '0')
        previewContainer.value.appendChild(ifr)
      }
    } catch (err) {
      // If aborted, don't treat as an error visible to the user
      if ((err as any)?.name === 'AbortError') {
        return
      }
      previewError.value = err instanceof Error ? err.message : String(err)
      throw err
    } finally {
      previewMessage.value = ''
      previewing.value = false
    }
  }

  // Ensure cleanup on unmount to avoid leaked object URLs & pending fetches
  onBeforeUnmount(() => {
    previewAbort?.abort()
    previewAbort = null
    if (previewDebounceTimer) {
      clearTimeout(previewDebounceTimer)
      previewDebounceTimer = null
    }
    clearIframeFallback()
  })

  return {
    previewing,
    previewMessage,
    previewError,
    scheduleGeneratePreview,
    generatePreview,
    clearPreview,
  }
}
