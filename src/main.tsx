import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import SiteModerationGuard from './SiteModerationGuard'
import { ScriptDetailPage, UploadPage } from './script-pages'
import { ExecutorDetailPage, ExecutorsPage } from './executors-page'
import './styles.css'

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
const application = page === 'upload' ? <UploadPage />
  : page === 'script' ? <ScriptDetailPage />
    : page === 'executors' ? <ExecutorsPage />
    : page === 'executor' ? <ExecutorDetailPage />
    : <App />

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SiteModerationGuard>{application}</SiteModerationGuard>
  </React.StrictMode>,
)
