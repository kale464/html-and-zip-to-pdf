import { ref, onMounted, onBeforeUnmount, type Ref } from 'vue'
// @ts-ignore
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf'
import 'pdfjs-dist/legacy/build/pdf.worker'

/**
 * Configure PDF.js worker.
 * Empty string is safe here because the worker is imported separately.
 */
pdfjsLib.GlobalWorkerOptions.workerSrc = ''
const getDocument = pdfjsLib.getDocument

/**
 * Composable to preview PDF blobs in a container.
 *
 * @param previewContainerRef - a ref to a HTMLDivElement where the PDF will be rendered
 * 
 * Responsibilities:
 * - Render PDF pages into canvases
 * - Handle resizing to maintain page widths
 * - Manage loading state and error state
 * - Clear preview on demand
 */
export function usePdfReview(previewContainerRef: Ref<HTMLDivElement | null>) {
  /** Reactive state indicating whether a PDF is currently being previewed */
  const previewing = ref(false)
  /** Reactive state holding error messages during rendering */
  const previewError = ref<string>('')

  /** Stores the last rendered PDF blob for re-rendering on resize */
  let lastBlob: Blob | null = null
  /** Timer ID for debounced resize handling */
  let resizeTimer: number | null = null

  /**
   * Render a PDF blob into the preview container.
   * Each page is rendered to a canvas and appended to the container.
   */
  async function renderPdfBlobToPreview(blob: Blob) {
    if (!previewContainerRef.value) {
      throw new Error('Preview container not ready')
    }

    const container = previewContainerRef.value
    container.innerHTML = '' // Clear previous preview

    try {
      const arrayBuffer = await blob.arrayBuffer()
      const pdf = await getDocument({ data: arrayBuffer }).promise

      const DPR = window.devicePixelRatio || 1
      const GAP_PX = 8 // space between pages

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber)

        // Compute scale to fit container width
        const baseViewport = page.getViewport({ scale: 1 })
        const containerInnerWidth = container.clientWidth
        const targetCssWidth = Math.max(0, containerInnerWidth - GAP_PX)
        const scale = targetCssWidth / baseViewport.width
        const renderViewport = page.getViewport({ scale: scale * DPR })

        // Prepare canvas element
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Unable to create canvas context')

        canvas.width = Math.floor(renderViewport.width)
        canvas.height = Math.floor(renderViewport.height)
        canvas.style.width = `${targetCssWidth}px`
        canvas.style.height = 'auto'
        canvas.style.marginBottom = '0.6rem'
        canvas.style.marginRight = `${GAP_PX}px`
        canvas.style.display = 'block'
        canvas.style.borderRadius = '6px'

        // Render PDF page to canvas
        await page.render({ canvasContext: ctx, viewport: renderViewport }).promise
        container.appendChild(canvas)
      }
    } catch (err) {
      throw err instanceof Error ? err : new Error(String(err))
    }
  }

  /**
   * Public function to render a PDF blob with loading/error state management.
   * Stores the blob for re-rendering on resize.
   */
  async function renderFromBlob(blob: Blob) {
    previewError.value = ''
    previewing.value = true
    lastBlob = blob
    try {
      await renderPdfBlobToPreview(blob)
    } catch (err) {
      previewError.value = err instanceof Error ? err.message : String(err)
      throw err
    } finally {
      previewing.value = false
    }
  }

  /**
   * Clear the preview container and reset state.
   */
  function clearPreview() {
    previewError.value = ''
    previewing.value = false
    lastBlob = null
    if (previewContainerRef.value) previewContainerRef.value.innerHTML = ''
  }

  /**
   * Handle window resize with debounce.
   * Re-renders the last PDF to adjust to the new container width.
   */
  function handleResizeDebounced() {
    if (resizeTimer) {
      window.clearTimeout(resizeTimer)
    }
    resizeTimer = window.setTimeout(async () => {
      if (lastBlob && previewContainerRef.value) {
        try {
          await renderPdfBlobToPreview(lastBlob)
        } catch (e) {
          // Fail silently on resize re-render
        }
      }
    }, 180)
  }

  /**
   * Lifecycle hook: setup event listeners on mount
   */
  onMounted(() => {
    window.addEventListener('resize', handleResizeDebounced)
    // Disable context menu on the preview container
    previewContainerRef.value?.addEventListener('contextmenu', (e) => e.preventDefault())
  })

  /**
   * Lifecycle hook: clean up event listeners on unmount
   */
  onBeforeUnmount(() => {
    window.removeEventListener('resize', handleResizeDebounced)
    if (resizeTimer) {
      window.clearTimeout(resizeTimer)
      resizeTimer = null
    }
  })

  // Expose reactive state and public methods
  return {
    previewError,
    previewing,
    clearPreview,
    renderFromBlob,
  }
}
