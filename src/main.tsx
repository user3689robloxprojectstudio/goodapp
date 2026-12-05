import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import SiteModerationGuard from './SiteModerationGuard'
import { ScriptDetailPage, UploadPage } from './script-pages'
import './styles.css'

const page = window.location.pathname.split('/').pop()?.toLowerCase()
const application = page === 'upload.html' ? <UploadPage />
  : page === 'script.html' ? <ScriptDetailPage />
    : <App />

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SiteModerationGuard>{application}</SiteModerationGuard>
  </React.StrictMode>,
)
