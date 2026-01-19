import { ref, type Ref } from 'vue'

/**
 * Manages editor state: HTML content, copy-to-clipboard and drop handling.
 *
 * Responsibilities:
 * - Hold the HTML content reactive state
 * - Provide clipboard copy behaviour with transient label feedback
 * - Provide a small validation function for HTML (presence & max length)
 *
 * Public contract:
 * - htmlContent: Ref<string>
 * - copyLabel: Ref<string>
 * - copyHtml(): Promise<void>
 * - onHtmlDropFile(content: string): void
 * - validateHtml(html?: string): true | throws Error
 * - clearEditor(): void
 */
export function useEditorState(initialHtml = `<h1>Hello</h1><p>Replace with your HTML or drag your HTML file here</p>`, htmlMaxChars = 5_000_000) {
  const htmlContent = ref<string>(initialHtml)
  const copyLabel = ref<string>('Copy HTML')
  let copyTimeout: ReturnType<typeof setTimeout> | null = null

  /**
   * Validates HTML content length and presence.
   * Throws on invalid input (keeps same behaviour as previous impl).
   */
  function validateHtml(html = htmlContent.value) {
    if (!html || !html.trim()) throw new Error('HTML content cannot be empty')
    if (html.length > htmlMaxChars) throw new Error('HTML is too large')
    return true
  }

  /**
   * Copy current HTML content to clipboard and show temporal feedback.
   * Errors are thrown to let the caller decide how to surface them.
   */
  async function copyHtml() {
    try {
      await navigator.clipboard.writeText(htmlContent.value)
      copyLabel.value = 'Copied!'
      if (copyTimeout) clearTimeout(copyTimeout)
      copyTimeout = setTimeout(() => (copyLabel.value = 'Copy HTML'), 4000)
    } catch (err) {
      // rethrow so caller (UI layer) can set a local error message
      throw err ?? new Error('Unable to copy to clipboard')
    }
  }

  /**
   * Handler for dropped HTML files (text content).
   * This only updates the state; callers should decide whether to trigger preview.
   */
  function onHtmlDropFile(content: string) {
    htmlContent.value = content
  }

  /**
   * Changes the content of the editor to make it empty
   */
  function clearEditor() {
    htmlContent.value = ''
  }

  return {
    htmlContent,
    copyLabel,
    copyHtml,
    onHtmlDropFile,
    validateHtml,
    clearEditor,
  }
}
