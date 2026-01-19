import { ref } from 'vue'

/**
 * Base URL for the PDF API.
 * Uses Vite environment variable if set, otherwise defaults to localhost.
 */
const API_BASE = (import.meta as any).env?.VITE_API_URL ?? 'http://localhost:8000'

/**
 * Composable for generating PDFs via backend API.
 * Handles HTML and ZIP-based PDF generation.
 * Provides state for loading/error and utility to download the resulting Blob.
 */
export function usePdfGeneration() {
  /** Reactive state indicating if a PDF is currently being generated */
  const generating = ref(false)
  /** Reactive state holding error messages from the API */
  const error = ref<string>('')

  /**
   * Trigger a download of a Blob in the browser.
   * @param blob - The PDF data as a Blob
   * @param suggestedName - Filename for the download (default: 'document.pdf')
   */
  function downloadBlob(blob: Blob, suggestedName = 'document.pdf') {
    const url = URL.createObjectURL(blob)
    try {
      const a = document.createElement('a')
      a.href = url
      a.download = suggestedName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } finally {
      // Revoke the object URL to free memory
      URL.revokeObjectURL(url)
    }
  }

  /**
   * Generate a PDF from raw HTML string by calling the backend API.
   * @param html - The HTML content to render as PDF
   * @param opts - Optional fetch options, e.g., AbortSignal
   * @returns Blob containing the generated PDF
   * @throws Error if API fails or HTML is empty
   */
  async function generateFromHtml(html: string, opts?: { signal?: AbortSignal }): Promise<Blob> {
    if (!html || !html.trim()) {
      throw new Error('HTML content cannot be empty')
    }

    generating.value = true
    error.value = ''
    try {
      const res = await fetch(`${API_BASE}/api/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html }),
        signal: opts?.signal,
      })

      if (!res.ok) {
        const contentType = res.headers.get('content-type') || ''
        let msg = `Server error: ${res.status}`
        try {
          if (contentType.includes('application/json')) {
            const json = await res.json()
            msg = (json?.message || json?.error || JSON.stringify(json)) || msg
          } else {
            const txt = await res.text()
            if (txt) msg = txt
          }
        } catch {
          // ignore parsing errors, use default msg
        }
        throw new Error(msg)
      }

      return await res.blob()
    } finally {
      generating.value = false
    }
  }

  /**
   * Generate a PDF from a ZIP file containing HTML/CSS/images.
   * @param file - ZIP file
   * @param opts - Optional fetch options, e.g., AbortSignal
   * @returns Blob containing the generated PDF
   * @throws Error if file is invalid or API fails
   */
  async function generateFromZip(file: File,opts?: { signal?: AbortSignal }): Promise<Blob> {
    if (!file) throw new Error('Please select a ZIP file containing at least one HTML file.')
    if (!file.name.toLowerCase().endsWith('.zip')) throw new Error('File must be a .zip')

    generating.value = true
    error.value = ''
    try {
      const fd = new FormData()
      fd.append('file', file, file.name)

      const res = await fetch(`${API_BASE}/api/pdf-zip`, {
        method: 'POST',
        body: fd,
        signal: opts?.signal,
      })

      if (!res.ok) {
        const contentType = res.headers.get('content-type') || ''
        let msg = `Server error: ${res.status}`
        try {
          if (contentType.includes('application/json')) {
            const json = await res.json()
            msg = (json?.message || json?.error || JSON.stringify(json)) || msg
          } else {
            const txt = await res.text()
            if (txt) msg = txt
          }
        } catch {
          // ignore parsing errors, use default msg
        }
        throw new Error(msg)
      }

      return await res.blob()
    } finally {
      generating.value = false
    }
  }

  // Expose reactive state and API methods
  return {
    error,
    generating,
    downloadBlob,
    generateFromHtml,
    generateFromZip,
  }
}
