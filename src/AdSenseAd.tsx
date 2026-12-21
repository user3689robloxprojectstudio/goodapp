import { useEffect, useRef, useState } from 'react'
import { acceptedCategory } from 'vanilla-cookieconsent'
import { advertisingConsentEvent, adsensePublisherId } from './cookie-consent'

declare global {
  interface Window {
    adsbygoogle?: Record<string, never>[]
  }
}

const slot = import.meta.env.VITE_ADSENSE_SLOT_ID?.trim() || '6521082710'
const wideScreen = '(min-width: 820px)'

export function AdSenseAd() {
  const [allowed, setAllowed] = useState(false)
  const [wide, setWide] = useState(() => window.matchMedia(wideScreen).matches)
  const requested = useRef(false)

  useEffect(() => {
    const sync = () => setAllowed(acceptedCategory('ads'))
    sync()
    window.addEventListener(advertisingConsentEvent, sync)
    return () => window.removeEventListener(advertisingConsentEvent, sync)
  }, [])

  useEffect(() => {
    const media = window.matchMedia(wideScreen)
    const sync = () => setWide(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (!slot || !allowed || !wide || requested.current) return
    requested.current = true
    window.adsbygoogle = window.adsbygoogle ?? []
    window.adsbygoogle.push({})
  }, [allowed, wide])

  if (!slot || !allowed) return null
  return <aside className="adsense-placement" aria-label="Advertisement">
    <span>Advertisement</span>
    <ins className="adsbygoogle adsense-unit" style={{ display: 'inline-block', width: '728px', height: '90px' }} data-ad-client={adsensePublisherId} data-ad-slot={slot} />
  </aside>
}
