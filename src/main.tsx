import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import SiteModerationGuard from './SiteModerationGuard'
import { ScriptDetailPage, UploadPage } from './script-pages'
import { KeyDetailPage, KeyUploadPage } from './key-pages'
import { ExecutorDetailPage, ExecutorsPage } from './executors-page'
import { ObfuscatorPage } from './obfuscator-page'
import { startCookieConsent } from './cookie-consent'
import 'vanilla-cookieconsent/dist/cookieconsent.css'
import './styles.css'

void startCookieConsent().catch((error: unknown) => {
  console.error('Cookie consent could not be started:', error)
  const notice = document.createElement('div')
  notice.className = 'cookie-consent-error'
  notice.setAttribute('role', 'alert')
  notice.textContent = 'Cookie settings could not be loaded. Advertising is disabled; please refresh the page.'
  document.body.appendChild(notice)
})

const pathname = window.location.pathname
let cleanPath = pathname
if (cleanPath.toLowerCase().endsWith('.html')) {
  cleanPath = cleanPath.toLowerCase().endsWith('/index.html') ? '/home' : cleanPath.slice(0, -5)
}
cleanPath = cleanPath.replace(/\/+$/, '') || '/'
if (cleanPath !== pathname) {
  window.history.replaceState(null, '', `${cleanPath}${window.location.search}${window.location.hash}`)
}

const page = cleanPath.split('/').pop()?.toLowerCase()
const application = page === 'upload-key' || (page === 'upload' && new URLSearchParams(window.location.search).get('type') === 'key') ? <KeyUploadPage />
  : page === 'key' ? <KeyDetailPage />
  : page === 'upload' ? <UploadPage />
  : page === 'script' ? <ScriptDetailPage />
    : page === 'executors' ? <ExecutorsPage />
    : page === 'executor' ? <ExecutorDetailPage />
    : page === 'obfuscator' ? <ObfuscatorPage />
    : <App />

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SiteModerationGuard>{application}</SiteModerationGuard>
  </React.StrictMode>,
)
