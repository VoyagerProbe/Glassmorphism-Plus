import type { Plugin } from 'vite'
import { execSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, renameSync, unlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { relative, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

import vueDevTools from 'vite-plugin-vue-devtools'

import { ensureReleaseWorkspace } from './scripts/release-paths'
import { parseNotes } from './src/utils/releaseNotes'

const require = createRequire(import.meta.url)
const fs = require('node:fs')
const archiver = require('archiver')

interface ThemeManifest {
  preview?: unknown
  version?: unknown
}

const themeJsonPath = resolve(__dirname, 'komari-theme.json')
const devApiTarget = process.env.VITE_API_TARGET || 'http://127.0.0.1:25774'

function readThemeManifest(): ThemeManifest {
  if (!existsSync(themeJsonPath))
    throw new Error('komari-theme.json not found')

  return JSON.parse(readFileSync(themeJsonPath, 'utf-8')) as ThemeManifest
}

function getThemeVersion(): string {
  const version = readThemeManifest().version

  if (typeof version !== 'string' || !version.trim())
    throw new TypeError('komari-theme.json does not contain a top-level string version field')

  return version.trim()
}

function getCommitHash(): string {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  }
  catch {
    return 'unknown'
  }
}

/**
 * Vite 插件：构建后打包 Komari 主题 Zip
 * theme.zip
 * ├── komari-theme.json
 * ├── preview.png
 * ├── LICENSE
 * └── dist/
 */
function komariThemeZip(): Plugin {
  return {
    name: 'komari-theme-zip',
    apply: 'build',
    closeBundle: async () => {
      if (process.env.KOMARI_SKIP_PACKAGE === '1') {
        console.log('[komari-theme-zip] Test build requested; installer packaging skipped')
        return
      }

      const distDir = resolve(__dirname, 'dist')
      const previewPath = resolve(__dirname, 'docs/preview.png')
      const licensePath = resolve(__dirname, 'LICENSE')
      const themeManifest = readThemeManifest()
      const releasePaths = ensureReleaseWorkspace(__dirname, getThemeVersion())
      const { installerPath: outputPath } = releasePaths
      const partialOutputPath = `${outputPath}.partial-${process.pid}`
      const manifestPreviewName = typeof themeManifest.preview === 'string' && themeManifest.preview.trim()
        ? themeManifest.preview.trim()
        : 'preview.png'

      if (!existsSync(distDir)) {
        console.log('[komari-theme-zip] dist directory not found, skipping zip creation')
        return
      }

      if (existsSync(partialOutputPath)) {
        throw new Error(`Refusing to reuse an existing partial installer: ${partialOutputPath}`)
      }

      // 安装包必须附带原始许可证，且不能通过符号链接引入其他文件。
      if (!existsSync(licensePath) || !lstatSync(licensePath).isFile() || lstatSync(licensePath).isSymbolicLink()) {
        throw new Error('Installer requires the original LICENSE as a regular file')
      }

      const output = fs.createWriteStream(partialOutputPath, { flags: 'wx' })
      const archive = archiver('zip', { zlib: { level: 9 } })

      return new Promise((resolve, reject) => {
        let settled = false

        const removePartialInstaller = () => {
          if (existsSync(partialOutputPath)) {
            unlinkSync(partialOutputPath)
          }
        }

        const fail = (error: Error) => {
          if (settled)
            return

          settled = true
          output.destroy()

          try {
            removePartialInstaller()
          }
          catch (cleanupError) {
            console.error('[komari-theme-zip] Partial installer cleanup failed:', cleanupError)
          }

          console.error('[komari-theme-zip] Error:', error)
          reject(error)
        }

        output.on('error', fail)
        output.on('close', () => {
          if (settled) {
            try {
              removePartialInstaller()
            }
            catch (cleanupError) {
              console.error('[komari-theme-zip] Partial installer cleanup failed:', cleanupError)
            }
            return
          }

          try {
            renameSync(partialOutputPath, outputPath)
            settled = true
            const sizeMB = (archive.pointer() / 1024 / 1024).toFixed(2)
            console.log(`[komari-theme-zip] Created ${relative(__dirname, outputPath)} (${sizeMB} MB)`)
            console.log(`[komari-theme-zip] Reserved snapshot paths: ${relative(__dirname, releasePaths.publishDirectory)}, ${relative(__dirname, releasePaths.releaseDirectory)}`)
            resolve(undefined)
          }
          catch (error) {
            fail(error instanceof Error ? error : new Error(String(error)))
          }
        })

        archive.on('error', fail)

        archive.pipe(output)

        archive.file(themeJsonPath, { name: 'komari-theme.json' })
        archive.file(licensePath, { name: 'LICENSE' })

        if (existsSync(previewPath)) {
          archive.file(previewPath, { name: 'preview.png' })
          if (manifestPreviewName !== 'preview.png') {
            archive.file(previewPath, { name: manifestPreviewName })
          }
        }

        archive.directory(distDir, 'dist')

        void archive.finalize().catch((error: unknown) => {
          fail(error instanceof Error ? error : new Error(String(error)))
        })
      })
    },
  }
}

const version = getThemeVersion()
const previousRelease = '3.1.0'
if (version !== require('./package.json').version)
  throw new Error('package.json and komari-theme.json versions differ')

const releaseNotes = readFileSync(resolve(__dirname, 'src/release-notes', `v${version}.md`), 'utf8')
const noteTables = parseNotes(releaseNotes, version, previousRelease).filter(block => block.kind === 'table')
if (version === '3.1.1' && (noteTables.length !== 1 || noteTables[0]?.headers.length !== 5 || noteTables[0].rows.length !== 11))
  throw new Error('Expected the five-column Ping table with all 11 time settings')

export default defineConfig({
  define: {
    __BUILD_VERSION__: JSON.stringify(version),
    __PREVIOUS_RELEASE__: JSON.stringify(previousRelease),
    __RELEASE_NOTES__: JSON.stringify(releaseNotes),
    __BUILD_GIT_HASH__: JSON.stringify(getCommitHash()),
  },
  plugins: [
    vue(),
    vueDevTools(),
    tailwindcss(),
    komariThemeZip(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: devApiTarget,
        changeOrigin: true,
        headers: { Origin: devApiTarget },
        rewriteWsOrigin: true,
        ws: true,
      },
      '/themes': {
        target: devApiTarget,
        changeOrigin: true,
        headers: { Origin: devApiTarget },
      },
    },
  },
  build: {
    target: ['es2018', 'safari15.4'],
    cssTarget: 'safari15.4',
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          'vue-vendor': ['vue', 'vue-router', 'pinia'],
          'echarts': ['echarts', 'vue-echarts'],
          'globe': ['globe.gl', 'three'],
          'reka-ui': ['reka-ui'],
          'vueuse': ['@vueuse/core'],
          'v3-services': [
            './src/services/history.service.ts',
            './src/services/metrics.service.ts',
            './src/services/request.service.ts',
            './src/services/cache.service.ts',
            './src/utils/osImageHelper.ts',
            './src/utils/metricSeries.ts',
            './src/composables/useNodePingDisplay.ts',
          ],
        },
      },
    },
  },
})
