const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

const root = path.join(__dirname, '..')

function load(file, mocks = {}, globals = {}) {
  const source = fs.readFileSync(path.join(root, 'src', file), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const context = { exports: {}, require: (name) => mocks[name] ?? require(name), ...globals }
  vm.runInNewContext(code, context)
  return context.exports
}

function elements(element, type) {
  if (!element || typeof element !== 'object') return []
  if (Array.isArray(element)) return element.flatMap((child) => elements(child, type))
  return [...(element.type === type ? [element] : []), ...elements(element.props?.children, type)]
}

function text(element) {
  if (typeof element === 'string') return element
  if (Array.isArray(element)) return element.map(text).join(' ')
  return element && typeof element === 'object' ? text(element.props?.children) : ''
}

const pageMocks = {
  './pages': { PageFrame: 'page-frame' },
  'lucide-react': new Proxy({}, { get: (_, key) => key }),
  react: { useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}], useEffect: () => {} },
  './sphere-release': { sphereRelease: { version: 'v.1.000.1', downloadUrl: '', notes: [] } },
}

test('Sphere renders an accessible release page using its own icon and Python/API details', () => {
  const { SphereExecutorPage } = load('sphere-executor-page.tsx', pageMocks)
  const page = SphereExecutorPage()
  assert.equal(page.type, 'page-frame')
  assert.equal(page.props.current, 'sphere')
  const heading = elements(page, 'h1')[0]
  assert.equal(heading.props.id, 'sphere-title')
  assert.equal(text(heading), 'Meet  Sphere.')
  assert.match(text(page), /Current version\s+v\.1\.000\.1/)
  assert.match(text(page), /Python-based main interface/)
  assert.match(text(page), /WeAreDevsAPI/)
  assert.match(text(page), /Download not available yet/)
  assert.match(text(page), /not a live session/)
  const images = elements(page, 'img')
  assert.ok(images.length >= 2)
  assert.ok(images.every((image) => image.props.src === '/assets/sphere%20executor%20icon.png'))
  assert.equal(fs.existsSync(path.join(root, 'public', 'assets', 'sphere executor icon.png')), true)
  const downloadButton = elements(page, 'button').find((button) => text(button).includes('Download latest release'))
  assert.equal(downloadButton.props.disabled, true)
  assert.equal(downloadButton.props['aria-describedby'], 'sphere-download-status')
  assert.ok(elements(page, 'a').some((link) => link.props.href === '/executors'))
  assert.ok(elements(page, 'a').some((link) => link.props.href === '#sphere-preview'))
  assert.ok(elements(page, 'section').some((section) => section.props.id === 'sphere-preview'))
  const tabs = elements(page, 'a').filter((link) => link.props.role === 'tab')
  assert.deepEqual(tabs.map((tab) => text(tab)), ['Overview', 'Updates', 'FAQ'])
  assert.equal(tabs[0].props['aria-selected'], true)
  assert.equal(tabs[1].props['aria-selected'], false)
  assert.equal(tabs[2].props['aria-selected'], false)
  assert.equal(elements(page, 'section').find((section) => section.props.id === 'updates').props.hidden, true)
  assert.match(text(page), /No release notes have been provided for this version yet/)
  assert.ok(elements(page, 'a').some((link) => link.props.href === '#faq' && text(link).includes('Is Sphere safe?')))
})

test('the existing executor route shows Sphere without an ID and WEAO details with an ID', () => {
  const browser = { location: { search: '' } }
  const mocks = {
    ...pageMocks,
    react: { useEffect: () => {}, useMemo: () => [], useState: (initial) => [initial === true ? false : initial, () => {}] },
    './supabase': { supabase: null },
    './RobloxVersions': { default: 'roblox-versions' },
    './sphere-executor-page': { SphereExecutorPage: () => 'sphere-page' },
  }
  const { ExecutorDetailPage } = load('executors-page.tsx', mocks, { window: browser, document: { title: '', querySelector: () => null }, URLSearchParams })
  assert.equal(ExecutorDetailPage().type, mocks['./sphere-executor-page'].SphereExecutorPage)
  browser.location.search = '?id=example'
  const detail = ExecutorDetailPage()
  assert.equal(detail.type, 'page-frame')
  assert.equal(detail.props.current, 'executors')
  assert.match(text(detail), /This executor is not available in the WEAO directory/)
})

test('Sphere is linked from navigation and has reduced-motion and responsive styling', () => {
  const home = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8')
  const frame = fs.readFileSync(path.join(root, 'src', 'pages.tsx'), 'utf8')
  const directory = fs.readFileSync(path.join(root, 'src', 'executors-page.tsx'), 'utf8')
  const styles = fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8')
  const html = fs.readFileSync(path.join(root, 'executor.html'), 'utf8')
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'))
  assert.match(home, /href="\/executor"/)
  assert.match(frame, /href="\/executor"/)
  assert.match(directory, /href="\/executor"/)
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.sphere-page \*, \.sphere-page \*::before, \.executor-own-link \{ animation: none !important; transition: none !important/)
  assert.match(styles, /@media \(max-width: 700px\)/)
  assert.match(html, /Sphere Executor — Current Version, Download and Updates/)
  assert.ok(vercel.rewrites.some((entry) => entry.source === '/executor' && entry.destination === '/executor.html'))
})

test('Sphere renders the configured official URL as the latest download', () => {
  const downloadUrl = 'https://www.scriptsforexe.net/releases/Sphere-v.1.000.1.exe'
  const { SphereExecutorPage } = load('sphere-executor-page.tsx', {
    ...pageMocks,
    './sphere-release': { sphereRelease: { version: 'v.1.000.1', downloadUrl, notes: ['Improved update checking.'] } },
  })
  const page = SphereExecutorPage()
  const download = elements(page, 'a').find((link) => text(link).includes('Download latest release'))
  assert.equal(download.props.href, downloadUrl)
  assert.equal(elements(page, 'button').some((button) => text(button).includes('Download latest release')), false)
  assert.match(text(page), /Latest release available for Windows/)
  assert.match(text(page), /Improved update checking/)
})

test('the Updates tab opens directly, switches panels, and supports keyboard navigation', () => {
  let state
  let currentHash = '#updates'
  let effect
  let focused
  let clicked
  const browser = { location: { get hash() { return currentHash } }, addEventListener: () => {}, removeEventListener: () => {} }
  const document = { getElementById: (id) => ({ focus: () => { focused = id }, click: () => { clicked = id } }) }
  const mocks = {
    ...pageMocks,
    react: {
      useState: (initial) => {
        if (state === undefined) state = initial()
        return [state, (next) => { state = next }]
      },
      useEffect: (callback) => { effect = callback },
    },
  }
  const { SphereExecutorPage } = load('sphere-executor-page.tsx', mocks, { window: browser, document })
  let page = SphereExecutorPage()
  let tabs = elements(page, 'a').filter((link) => link.props.role === 'tab')
  assert.equal(tabs[1].props['aria-selected'], true)
  assert.equal(tabs[1].props.tabIndex, 0)
  assert.equal(elements(page, 'section').find((section) => section.props.id === 'updates').props.hidden, false)
  assert.equal(elements(page, 'div').find((div) => div.props.id === 'overview').props.hidden, true)
  let prevented = false
  tabs[1].props.onKeyDown({ key: 'ArrowLeft', preventDefault: () => { prevented = true } })
  assert.equal(prevented, true)
  assert.equal(focused, 'sphere-tab-overview')
  assert.equal(clicked, 'sphere-tab-overview')
  tabs[0].props.onClick()
  currentHash = ''
  page = SphereExecutorPage()
  tabs = elements(page, 'a').filter((link) => link.props.role === 'tab')
  assert.equal(tabs[0].props['aria-selected'], true)
  assert.equal(elements(page, 'section').find((section) => section.props.id === 'updates').props.hidden, true)
  tabs[1].props.onClick()
  assert.equal(state, 'updates')
  page = SphereExecutorPage()
  tabs = elements(page, 'a').filter((link) => link.props.role === 'tab')
  tabs[1].props.onKeyDown({ key: 'ArrowRight', preventDefault: () => {} })
  assert.equal(focused, 'sphere-tab-faq')
  assert.equal(clicked, 'sphere-tab-faq')
  tabs[1].props.onKeyDown({ key: 'End', preventDefault: () => {} })
  assert.equal(clicked, 'sphere-tab-faq')
  assert.equal(typeof effect, 'function')
})

test('the FAQ explains VirusTotal flags without claiming Sphere is safe', () => {
  const browser = { location: { hash: '#faq' } }
  const { SphereExecutorPage } = load('sphere-executor-page.tsx', pageMocks, { window: browser })
  const page = SphereExecutorPage()
  const faq = elements(page, 'section').find((section) => section.props.id === 'faq')
  const tabs = elements(page, 'a').filter((link) => link.props.role === 'tab')
  assert.equal(faq.props.hidden, false)
  assert.equal(faq.props['aria-labelledby'], 'sphere-tab-faq')
  assert.equal(tabs[2].props['aria-selected'], true)
  assert.equal(elements(page, 'section').find((section) => section.props.id === 'updates').props.hidden, true)
  assert.match(text(faq), /Is Sphere safe\? Why does VirusTotal flag it\?/)
  assert.match(text(faq), /natural behavior of an executor/)
  assert.match(text(faq), /does not prove that it is safe/)
  assert.match(text(faq), /not independently verified that Sphere is safe or virus-free/)
  assert.match(text(faq), /don’t disable your antivirus/)
})

test('the version endpoint returns only the published version with public caching and CORS', () => {
  const raw = fs.readFileSync(path.join(root, 'public', 'executor', 'version.json'), 'utf8')
  assert.deepEqual(JSON.parse(raw), { version: 'v.1.000.1' })
  assert.equal(raw.trim(), '{"version":"v.1.000.1"}')
  const release = load('sphere-release.ts').sphereRelease
  assert.equal(release.version, JSON.parse(raw).version)
  if (release.downloadUrl) {
    const url = new URL(release.downloadUrl)
    assert.equal(url.protocol, 'https:')
    assert.equal(url.username, '')
    assert.equal(url.password, '')
  }
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'))
  const headers = Object.fromEntries(vercel.headers.find((entry) => entry.source === '/executor/version.json').headers.map(({ key, value }) => [key, value]))
  assert.equal(headers['Content-Type'], 'application/json')
  assert.equal(headers['Cache-Control'], 'public, max-age=60')
  assert.equal(headers['Access-Control-Allow-Origin'], '*')
})

test('Vite serves the version endpoint as public, cacheable JSON over HTTP', async () => {
  const { createServer } = await import('vite')
  const server = await createServer({ root, server: { host: '127.0.0.1', port: 0, strictPort: true } })
  try {
    await server.listen()
    const address = server.httpServer.address()
    const response = await fetch(`http://127.0.0.1:${address.port}/executor/version.json`, { headers: { Origin: 'https://example.com' } })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^application\/json(?:;|$)/)
    assert.equal(response.headers.get('cache-control'), 'public, max-age=60')
    assert.equal(response.headers.get('access-control-allow-origin'), '*')
    assert.deepEqual(await response.json(), { version: 'v.1.000.1' })
  } finally {
    await server.close()
  }
})
