import { useEffect, useRef, useState } from 'react'

type TurnstileApi = {
  render: (container: HTMLElement, options: {
    sitekey: string
    theme: 'dark'
    callback: (token: string) => void
    'expired-callback': () => void
    'error-callback': () => void
  }) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

export const turnstileSiteKey = import.meta.env.VITE_CLOUDFLARE_TURNSTILE_SITE_KEY

let scriptPromise: Promise<void> | null = null

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve()
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => {
      scriptPromise = null
      reject(new Error('Could not load Cloudflare Turnstile.'))
    }
    document.head.appendChild(script)
  })
  return scriptPromise
}

export function TurnstileWidget({ onTokenChange }: { onTokenChange: (token: string | null) => void }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const onTokenChangeRef = useRef(onTokenChange)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    onTokenChangeRef.current = onTokenChange
  }, [onTokenChange])

  useEffect(() => {
    if (!turnstileSiteKey) return
    let active = true
    let widgetId: string | null = null

    void loadTurnstile().then(() => {
      if (!active || !containerRef.current || !window.turnstile) return
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: turnstileSiteKey,
        theme: 'dark',
        callback: (token) => onTokenChangeRef.current(token),
        'expired-callback': () => onTokenChangeRef.current(null),
        'error-callback': () => onTokenChangeRef.current(null),
      })
    }).catch(() => {
      if (!active) return
      setLoadError(true)
      onTokenChangeRef.current(null)
    })

    return () => {
      active = false
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId)
    }
  }, [])

  return (
    <div className="turnstile-widget">
      {turnstileSiteKey
        ? <div ref={containerRef} />
        : <p className="turnstile-message">Cloudflare Turnstile is not configured.</p>}
      {loadError && <p className="turnstile-message">Security check unavailable. Please reload and try again.</p>}
    </div>
  )
}
