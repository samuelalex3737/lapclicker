/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The agent port the dev proxy forwards to. Playwright runs its own agent on a
// separate port so it never collides with a real agent on 7777.
const agentPort = Number(process.env.LAPCLICKER_AGENT_PORT ?? '7777')
const agentHttp = `http://127.0.0.1:${String(agentPort)}`
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

/** The Android app's own version, as set for the store. */
function androidVersion(): string {
  const gradle = readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8')
  const version = /versionName "([^"]+)"/.exec(gradle)?.[1]
  if (version === undefined) throw new Error('No versionName in android/app/build.gradle')
  return version
}

// `--mode android` (npm run build:android, with .env.android) builds the copy bundled into the
// Android app: no service worker (the app ships its files) and its own output folder.
export default defineConfig(({ mode }) => {
  const android = mode === 'android'
  return {
    // The browser page never uses Capacitor (everything native sits behind __ANDROID__); a stub
    // keeps the real library out of that build.
    resolve: android
      ? {}
      : { alias: { '@capacitor/core': fileURLToPath(new URL('./src/lib/capacitorStub.ts', import.meta.url)) } },
    define: {
      __APP_VERSION__: JSON.stringify(android ? androidVersion() : pkg.version),
      // A literal true/false, so the other build's code is removed entirely.
      __ANDROID__: JSON.stringify(android),
    },
    plugins: [
      react(),
      tailwindcss(),
      !android &&
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        // Service workers need a secure context (HTTPS or localhost). On plain LAN http
        // the browser skips registration and the app works the same, just not offline.
        manifest: {
          name: 'LapClicker',
          short_name: 'LapClicker',
          description: 'Control your laptop from your phone.',
          theme_color: '#07070b',
          background_color: '#07070b',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,woff2}', 'icons/*.png'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/ws/, /^\/desktop/, /^\/calibration/],
        },
      }),
    ],
    server: {
      host: true,
      port: 5173,
      proxy: {
        '/api': { target: agentHttp, changeOrigin: false },
        '/ws': { target: agentHttp, ws: true, changeOrigin: false },
      },
    },
    build: {
      // The agent serves the built app from its package (git-ignored); the Android app's copy
      // goes to dist-android, which Capacitor copies into android/ (also git-ignored).
      outDir: android
        ? fileURLToPath(new URL('./dist-android', import.meta.url))
        : fileURLToPath(new URL('../agent/lapclicker/static', import.meta.url)),
      emptyOutDir: true,
      rolldownOptions: {
        output: {
          // Libraries change less often than app code, so they get their own cacheable chunks.
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            // Module ids use forward slashes on every OS.
            if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
            if (id.includes('motion')) return 'motion'
            if (id.includes('zod')) return 'zod'
            return 'vendor'
          },
        },
      },
    },
    test: {
      include: ['tests/unit/**/*.test.ts'],
      environment: 'node',
    },
  }
})
