import * as CookieConsent from 'vanilla-cookieconsent'

const adPages = new Set(['/', '/home', '/index', '/explore', '/creators', '/script'])
export const adsensePublisherId = 'ca-pub-8420145693292318'
export const advertisingConsentEvent = 'adsense-consent-change'
const adsenseScriptId = 'adsense-auto-ads'
const adsenseTemplateId = 'adsense-loader-template'

function currentPage() {
  return window.location.pathname.toLowerCase().replace(/\.html$/, '').replace(/\/+$/, '') || '/'
}

function loadAds() {
  if (!adPages.has(currentPage())) return
  const allowed = CookieConsent.acceptedCategory('ads')
  window.dispatchEvent(new Event(advertisingConsentEvent))
  if (!allowed || document.getElementById(adsenseScriptId)) return

  const template = document.getElementById(adsenseTemplateId) as HTMLTemplateElement | null
  const templateScript = template?.content.querySelector('script')
  // Cloning an inert template script would preserve its non-executable state.
  const script = document.createElement('script')
  script.id = adsenseScriptId
  script.async = templateScript?.async ?? true
  script.src = templateScript?.src ?? `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsensePublisherId}`
  script.crossOrigin = templateScript?.crossOrigin ?? 'anonymous'
  script.onerror = () => console.error('Google AdSense could not be loaded.')
  document.head.appendChild(script)
}

export function showCookieSettings() {
  CookieConsent.showPreferences()
}

export function startCookieConsent() {
  return CookieConsent.run({
    autoShow: currentPage() !== '/privacy',
    disablePageInteraction: true,
    manageScriptTags: false,
    guiOptions: {
      consentModal: { layout: 'box', position: 'middle center', equalWeightButtons: true, flipButtons: true },
      preferencesModal: { layout: 'box', equalWeightButtons: true, flipButtons: true },
    },
    categories: {
      necessary: { enabled: true, readOnly: true },
      analytics: {},
      ads: { autoClear: { cookies: [{ name: /^_{1,2}(gads|gpi|eoi)$/ }] } },
    },
    onConsent: loadAds,
    onChange: ({ changedCategories }) => {
      if (!changedCategories.includes('ads')) return
      if (CookieConsent.acceptedCategory('ads')) {
        loadAds()
      } else if (document.getElementById(adsenseScriptId)) {
        window.location.reload()
      }
    },
    language: {
      default: 'en',
      translations: {
        en: {
          consentModal: {
            title: '<span class="cc-brand-logo"><img src="/assets/brand-icon.svg" alt="" /></span>ScriptsForExe.net asks for your consent to use your personal data for the following purposes:',
            description: '• Personalised advertising and content, advertising and content measurement, audience research and services development<br><br>' +
              '• Store and/or access information on a device<br><br>' +
              'If you consent, your personal data and information from your device (cookies, unique identifiers, and other device data) may be stored by, accessed by and shared with partners, or used specifically by this site.',
            acceptAllBtn: 'Consent',
            acceptNecessaryBtn: 'Do not consent',
            showPreferencesBtn: 'Manage options',
            footer: '<a href="/privacy">Privacy policy</a>',
          },
          preferencesModal: {
            title: 'Manage your privacy options',
            acceptAllBtn: 'Consent to all',
            acceptNecessaryBtn: 'Do not consent',
            savePreferencesBtn: 'Confirm choices',
            sections: [
              {
                title: 'How can I change my choice?',
                description: 'You can update or withdraw your consent at any time via our Cookie Settings link.',
              },
              {
                title: 'Strictly Necessary Cookies',
                description: 'Required for basic website security and functionality. These cannot be switched off.',
                linkedCategory: 'necessary',
              },
              {
                title: 'Analytics & Audience Research',
                description: 'Allows traffic measurement and helps us understand how visitors use the website.',
                linkedCategory: 'analytics',
              },
              {
                title: 'Personalised Advertising & Content',
                description: 'Allows us and our partners to store and access information on your device to show relevant ads.',
                linkedCategory: 'ads',
              },
            ],
          },
        },
      },
    },
  })
}
