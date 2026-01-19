<template>
  <!--
    Main page layout for HTML/ZIP → PDF application.
    Combines editor and ZIP upload modes with live preview.
    Uses composables to handle PDF generation, preview, and theme.
  -->
  <div class="page">
    <div class="container">
      <!-- Header section -->
      <header class="header">
        <div class="header-left">
          <h1>HTML / ZIP → PDF</h1>
          <div class="subtitle">FastAPI + WeasyPrint</div>
        </div>

        <div class="header-right">
          <!-- Theme toggle component (light/dark mode) -->
          <ThemeToggle :is-dark="isDark" @toggle="toggleTheme" />
        </div>
      </header>

      <!-- Main content: editor/ZIP + preview -->
      <main class="card layout-with-preview">
        <!-- Left panel: editor or ZIP uploader -->
        <section class="left">
          <!-- Switch between editor and ZIP upload modes -->
          <MethodSwitch v-model="method" />

          <!-- Filename input -->
          <div class="toolbar">
            <label for="filename">Filename</label>
            <input id="filename" v-model="filename" placeholder="document.pdf" class="input" />

            <button v-if="method === 'editor'" class="btn btn-outline" @click="toggleFullscreen">
              Fullscreen
            </button>
          </div>

          <!-- HTML editor (editor mode only) -->
          <HtmlEditor v-if="method === 'editor'" v-model="htmlContent" @drop-file="onHtmlDropFile" :class="{ fullscreen: isFullscreen }" />

          <!-- HTML editor in fullscreen -->
          <div v-if="isFullscreen && method === 'editor'" class="fullscreen-footer">
            <div class="fullscreen-info" :class="{ warning: htmlAlmostMax }">
              {{ htmlLengthDisplay }}
            </div>
          
            <button class="btn btn-outline" aria-label="Exit fullscreen" @click="toggleFullscreen">
              Exit Fullscreen
            </button>
          </div>

          <!-- Affichage du compteur -->
          <div v-if="method === 'editor'" class="input-info" :class="{ warning: htmlAlmostMax }">
            {{ htmlLengthDisplay }}
          </div>

          <!-- ZIP uploader (zip mode only) -->
          <ZipUploader v-else v-model:file="zipFile" v-model:name="zipName" />

          <!-- Affichage de la taille du ZIP -->
          <div v-if="method === 'zip'" class="input-info" :class="{ warning: zipAlmostMax }">
            {{ zipSizeDisplay }}
          </div>

          <!-- Action buttons -->
          <ActionButtons
            :method="method"
            :generating="generating"
            :previewing="previewing"
            :has-zip="!!zipFile"
            :html-content="htmlContent"
            :copy-label="copyLabel"
            :zip-size="zipSize"
            :html-max="htmlMax"
            :zip-max="zipMax"
            @generate="handleGeneratePdf"
            @upload-zip="handleUploadZip"
            @preview="generatePreview"
            @copy-html="copyHtml"
            @clear="clearEditorOrZip"
          />
          
          <!-- Progress bar -->
          <div v-if="previewing || progress > 0" class="progress-bar-wrapper">
            <div class="progress-bar" :style="{ width: progress + '%' }"></div>
          </div>

          <!-- Local error display -->
          <div v-if="localError" class="error" role="alert">
            {{ localError }}
          </div>
        </section>

        <!-- Right panel: preview -->
        <aside class="preview-area" aria-live="polite">
          <div class="preview-header">
            <strong>Preview</strong>
            <button class="btn btn-ghost small" @click="clearPreview">
              Clear
            </button>
          </div>

          <div class="preview-body" :aria-busy="previewing">
            <!-- Loading state -->
            <div v-if="previewing" class="preview-loading">
              {{ previewMessage }}
            </div>

            <!-- Error state -->
            <div v-else-if="previewError" class="error" role="alert">
              {{ previewError }}
            </div>

            <!-- PDF preview container -->
            <div ref="previewContainer" class="preview-container"></div>
          </div>
        </aside>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * Root application component.
   *
   * Responsibilities:
   * - Layout composition
   * - Wire UI components to the usePdfManager composable
   * - No business logic (delegated to composables)
   */
  import { ref, onMounted, onUnmounted } from 'vue'

  import ActionButtons from './components/ActionButtons.vue'
  import HtmlEditor from './components/HtmlEditor.vue'
  import MethodSwitch from './components/MethodSwitch.vue'
  import ThemeToggle from './components/ThemeToggle.vue'
  import ZipUploader from './components/ZipUploader.vue'

  import { usePdfManager } from './composables/usePdfManager'

  // DOM reference used by the preview controller
  const previewContainer = ref<HTMLDivElement | null>(null)

  // Initialize the high-level PDF manager
  const {
    // editor
    htmlContent,
    copyLabel,
    copyHtml,
    onHtmlDropFile,

    // zip
    zipFile,
    zipName,
    
    // UI / theme
    filename,
    method,
    isDark,
    toggleTheme,

    // generation / preview
    generating,
    progress,
    previewing,
    previewMessage,
    previewError,
    generatePreview,
    clearPreview,
    handleGeneratePdf,
    handleUploadZip,

    // error handling
    localError,
    clearEditorOrZip,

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
  } = usePdfManager(previewContainer)
</script>

<style>
  @import './css/main.css';
</style>
