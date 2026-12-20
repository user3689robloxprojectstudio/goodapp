import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const adsenseContentPages = new Set(['/index.html', '/explore.html', '/creators.html', '/script.html'])
const adsensePublisherId = 'ca-pub-8420145693292318'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'adsense-auto-ads',
      transformIndexHtml(html, context) {
        const page = context.path.split('?')[0]
        if (!adsenseContentPages.has(page)) return html
        const tag = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsensePublisherId}" crossorigin="anonymous"></script>`
        return html.replace('</head>', `  ${tag}\n</head>`)
      },
    },
  ],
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
