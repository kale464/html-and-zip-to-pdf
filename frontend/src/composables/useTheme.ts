import { ref } from 'vue'

/**
 * Composable responsible for handling application theme (light / dark).
 *
 * - Keeps theme state reactive
 * - Syncs theme with the DOM (`<html>` class)
 * - Persists user preference in localStorage
 * - Falls back to system preference when no explicit choice is stored
 */
export function useTheme() {
  /**
   * Reactive flag indicating whether dark mode is enabled.
   */
  const isDark = ref(false)

  /**
   * Apply or remove the `dark` class on the root HTML element.
   * This is typically used by CSS frameworks (e.g. Tailwind).
   */
  function applyDarkClass(dark: boolean) {
    document.documentElement.classList.toggle('dark', dark)
  }

  /**
   * Toggle between light and dark themes.
   *
   * - Updates reactive state
   * - Updates DOM class
   * - Persists the choice in localStorage
   */
  function toggleTheme() {
    isDark.value = !isDark.value
    applyDarkClass(isDark.value)
    localStorage.setItem('theme', isDark.value ? 'dark' : 'light')
  }

  /**
   * Initialize theme on application startup.
   *
   * Priority order:
   * 1. Explicit user preference stored in localStorage
   * 2. System preference via `prefers-color-scheme`
   */
  function setupTheme() {
    const saved = localStorage.getItem('theme')

    isDark.value =
      saved === 'dark'
        ? true
        : saved === 'light'
          ? false
          : window.matchMedia('(prefers-color-scheme: dark)').matches

    applyDarkClass(isDark.value)
  }

  return {
    isDark,
    toggleTheme,
    setupTheme,
  }
}
