import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const versionPath = '/executor/version.json'
const versionHeaders = {
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=60',
  'Access-Control-Allow-Origin': '*',
}

function addVersionHeaders(request: { url?: string }, response: { setHeader(name: string, value: string): unknown }, next: () => void) {
  if (request.url?.split('?')[0] === versionPath) {
    Object.entries(versionHeaders).forEach(([key, value]) => response.setHeader(key, value))
  }
  next()
}

export default defineConfig({
  plugins: [react(), {
    name: 'sphere-version-headers',
    configureServer(server) {
      server.middlewares.use(addVersionHeaders)
    },
    configurePreviewServer(server) {
      server.middlewares.use(addVersionHeaders)
    },
  }],
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        notFound: resolve(root, '404.html'),
        completed: resolve(root, 'completed.html'),
        info: resolve(root, 'info.html'),
        resetPassword: resolve(root, 'reset-password.html'),
        explore: resolve(root, 'explore.html'),
        creators: resolve(root, 'creators.html'),
        executors: resolve(root, 'executors.html'),
        executor: resolve(root, 'executor.html'),
        obfuscator: resolve(root, 'obfuscator.html'),
        dashboard: resolve(root, 'dashboard.html'),
        settings: resolve(root, 'settings.html'),
        uploads: resolve(root, 'uploads.html'),
        analytics: resolve(root, 'analytics.html'),
        login: resolve(root, 'login.html'),
        profile: resolve(root, 'profile.html'),
        admin: resolve(root, 'admin.html'),
        ban: resolve(root, 'ban.html'),
        warn: resolve(root, 'warn.html'),
        lockdown: resolve(root, 'lockdown.html'),
        rules: resolve(root, 'rules.html'),
        terms: resolve(root, 'terms.html'),
        privacy: resolve(root, 'privacy.html'),
        upload: resolve(root, 'upload.html'),
        uploadKey: resolve(root, 'upload-key.html'),
        key: resolve(root, 'key.html'),
        script: resolve(root, 'script.html'),
      },
    },
  },
})
