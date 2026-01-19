import { ref } from 'vue'

/**
 * Manages ZIP upload state and validation.
 *
 * Responsibilities:
 * - Hold the selected File and its name
 * - Validate extension and size
 *
 * Public contract:
 * - zipFile: Ref<File | null>
 * - zipName: Ref<string>
 * - validateZip(file?: File | null): true | throws Error
 * - clearZip(): void
 */
export function useZipState(maxZipBytes = 500 * 1024 * 1024) {
  const zipFile = ref<File | null>(null)
  const zipName = ref<string>('')

  function validateZip(file = zipFile.value) {
    if (!file) throw new Error('Please select a .zip file')
    if (!file.name.toLowerCase().endsWith('.zip')) throw new Error('Please select a .zip file')
    if (file.size > maxZipBytes) throw new Error('ZIP too large')
    return true
  }

  function clearZip() {
    zipFile.value = null
    zipName.value = ''
  }

  return {
    zipFile,
    zipName,
    validateZip,
    clearZip,
  }
}
