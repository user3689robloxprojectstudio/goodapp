import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        notFound: resolve(root, '404.html'),
        completed: resolve(root, 'completed.html'),
        explore: resolve(root, 'explore.html'),
        creators: resolve(root, 'creators.html'),
        dashboard: resolve(root, 'dashboard.html'),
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
        script: resolve(root, 'script.html'),
      },
    },
  },
})
