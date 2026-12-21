const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

function createConsent(pathname = '/', templateScript = null) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'cookie-consent.ts'), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const scripts = []
  let config
  let adsAllowed = false
  let reloads = 0
  let preferencesOpened = 0
  const events = []
  const cookieConsent = {
    run: (value) => { config = value; return Promise.resolve() },
    acceptedCategory: (category) => category === 'ads' && adsAllowed,
    showPreferences: () => { preferencesOpened++ },
  }
  const context = {
    exports: {},
    require: () => cookieConsent,
    window: { location: { pathname, reload: () => { reloads++ } }, dispatchEvent: (event) => { events.push(event.type) } },
    Event,
    document: {
      getElementById: (id) => scripts.find((script) => script.id === id) ?? (id === 'adsense-loader-template' && templateScript ? { content: { querySelector: () => templateScript } } : null),
      createElement: () => ({}),
      head: { appendChild: (script) => { scripts.push(script) } },
    },
    console,
  }
  vm.runInNewContext(code, context)
  context.exports.startCookieConsent()
  return {
    config,
    scripts,
    setAdsAllowed: (value) => { adsAllowed = value },
    getReloads: () => reloads,
    showCookieSettings: context.exports.showCookieSettings,
    getPreferencesOpened: () => preferencesOpened,
    events,
  }
}

test('requires a choice and loads ads only after advertising consent', () => {
  const consent = createConsent()
  assert.equal(consent.config.categories.necessary.enabled, true)
  assert.equal(consent.config.categories.necessary.readOnly, true)
  assert.equal(consent.config.categories.ads.enabled, undefined)
  assert.ok(consent.config.language.translations.en.consentModal.acceptNecessaryBtn)

  consent.config.onConsent()
  assert.equal(consent.scripts.length, 0)
  consent.setAdsAllowed(true)
  consent.config.onChange({ changedCategories: ['ads'] })
  consent.config.onConsent()
  assert.equal(consent.scripts.length, 1)
  assert.equal(consent.scripts[0].src, 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8420145693292318')
  assert.equal(consent.scripts[0].async, true)
  assert.equal(consent.scripts[0].crossOrigin, 'anonymous')
  assert.ok(consent.events.includes('adsense-consent-change'))
})

test('activates the exact HTML snippet only after consent and never inserts it twice', () => {
  const template = {
    async: true,
    src: 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8420145693292318',
    crossOrigin: 'anonymous',
    cloneNode() { assert.fail('Cloning an inert template script would not execute it') },
  }
  const consent = createConsent('/home', template)
  consent.config.onConsent()
  assert.equal(consent.scripts.length, 0)
  consent.setAdsAllowed(true)
  consent.config.onConsent()
  consent.config.onChange({ changedCategories: ['ads'] })
  assert.equal(consent.scripts.length, 1)
  assert.notEqual(consent.scripts[0], template)
  assert.equal(consent.scripts[0].id, 'adsense-auto-ads')
  assert.equal(consent.scripts[0].src, template.src)
  assert.equal(consent.scripts[0].async, true)
  assert.equal(consent.scripts[0].crossOrigin, 'anonymous')
})

test('the ad-enabled HTML pages contain an inert copy of the provided snippet and verification tag', () => {
  const root = path.join(__dirname, '..')
  for (const file of ['index.html', 'explore.html', 'creators.html', 'script.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8')
    assert.match(html, /<template id="adsense-loader-template">\s*<script async src="https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-8420145693292318" crossorigin="anonymous"><\/script>\s*<\/template>/)
    assert.match(html, /<meta name="google-adsense-account" content="ca-pub-8420145693292318" \/>/)
  }
  assert.equal(fs.readFileSync(path.join(root, 'public', 'ads.txt'), 'utf8').trim(), 'google.com, pub-8420145693292318, DIRECT, f08c47fec0942fa0')
})

test('only loads ads on the original content pages', () => {
  for (const pathname of ['/', '/home', '/index.html', '/explore', '/creators.html', '/script']) {
    const consent = createConsent(pathname)
    consent.setAdsAllowed(true)
    consent.config.onConsent()
    assert.equal(consent.scripts.length, 1, pathname)
  }
  for (const pathname of ['/upload', '/privacy', '/executors', '/admin', '/dashboard', '/settings', '/uploads', '/analytics']) {
    const consent = createConsent(pathname)
    consent.setAdsAllowed(true)
    consent.config.onConsent()
    assert.equal(consent.scripts.length, 0, pathname)
  }
  assert.equal(createConsent('/privacy.html').config.autoShow, false)
  assert.equal(createConsent('/home').config.autoShow, true)
})

test('withdrawal reloads a page with loaded ads and settings reopen', () => {
  const consent = createConsent('/script')
  consent.setAdsAllowed(true)
  consent.config.onConsent()
  consent.config.onChange({ changedCategories: ['analytics'] })
  assert.equal(consent.getReloads(), 0)
  consent.setAdsAllowed(false)
  consent.config.onChange({ changedCategories: ['ads'] })
  assert.equal(consent.getReloads(), 1)
  consent.showCookieSettings()
  assert.equal(consent.getPreferencesOpened(), 1)

  const noAds = createConsent('/privacy')
  noAds.config.onChange({ changedCategories: ['ads'] })
  assert.equal(noAds.getReloads(), 0)
})

function createAd(slot, initialAllowed = false, wide = true) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'AdSenseAd.tsx'), 'utf8')
    .replace('import.meta.env.VITE_ADSENSE_SLOT_ID', 'env.VITE_ADSENSE_SLOT_ID')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const queue = []
  const listeners = new Map()
  const ref = { current: false }
  const context = {
    exports: {},
    env: { VITE_ADSENSE_SLOT_ID: slot },
    window: {
      adsbygoogle: queue,
      matchMedia: () => ({ matches: wide, addEventListener() {}, removeEventListener() {} }),
      addEventListener: (event, callback) => listeners.set(event, callback),
      removeEventListener: (event) => listeners.delete(event),
    },
    require: (name) => name === 'react' ? {
      useState: (initial) => [typeof initial === 'function' ? initial() : initialAllowed, () => {}],
      useRef: () => ref,
      useEffect: (callback) => { const cleanup = callback(); if (typeof cleanup === 'function') cleanup() },
    } : name === 'vanilla-cookieconsent' ? { acceptedCategory: () => initialAllowed }
      : name === './cookie-consent' ? { advertisingConsentEvent: 'adsense-consent-change', adsensePublisherId: 'ca-pub-8420145693292318' }
        : require(name),
  }
  vm.runInNewContext(code, context)
  return { render: context.exports.AdSenseAd, queue, listeners }
}

test('explicit ad unit uses the provided default and requires advertising consent and enough space', () => {
  const defaultSlot = createAd('', true)
  assert.equal(defaultSlot.render().props.children[1].props['data-ad-slot'], '6521082710')
  const notConsented = createAd('1234567890', false)
  assert.equal(notConsented.render(), null)
  assert.equal(notConsented.queue.length, 0)
  const narrow = createAd('1234567890', true, false)
  assert.ok(narrow.render())
  assert.equal(narrow.queue.length, 0)
})

test('explicit 728x90 ad unit queues a request only after consent', () => {
  const ad = createAd('1234567890', true)
  const element = ad.render()
  assert.equal(element.props['aria-label'], 'Advertisement')
  assert.equal(element.props.children[1].props['data-ad-client'], 'ca-pub-8420145693292318')
  assert.equal(element.props.children[1].props['data-ad-slot'], '1234567890')
  assert.equal(element.props.children[1].props.style.width, '728px')
  assert.equal(element.props.children[1].props.style.height, '90px')
  assert.equal(element.props.children[1].props['data-ad-format'], undefined)
  assert.equal(ad.queue.length, 1)
  ad.render()
  assert.equal(ad.queue.length, 1)
  assert.equal(ad.listeners.has('adsense-consent-change'), false)
})
