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
  './sphere-release': { sphereRelease: { version: 'v.1.00.004', downloadUrl: '', downloadAvailable: false, notes: [] } },
}

test('Sphere renders an accessible release page using its own icon, gallery, and Python/API details', () => {
  const { SphereExecutorPage, SphereImageGallery } = load('sphere-executor-page.tsx', pageMocks)
  const page = SphereExecutorPage()
  assert.equal(page.type, 'page-frame')
  assert.equal(page.props.current, 'sphere')
  const heading = elements(page, 'h1')[0]
  assert.equal(heading.props.id, 'sphere-title')
  assert.equal(text(heading), 'Meet  Sphere.')
  assert.match(text(page), /Current version\s+v\.1\.00\.004/)
  assert.equal(text(elements(page, 'h3')[0]), 'v.1.00.004')
  assert.match(text(page), /Python-based main interface/)
  assert.match(text(page), /WeAreDevsAPI/)
  assert.match(text(page), /Download not available yet/)
  assert.match(text(page), /not a live session/)
  const images = elements(page, 'img')
  assert.deepEqual(images.map((image) => image.props.src), ['/assets/sphere%20executor%20icon.png'])
  assert.equal(elements(page, SphereImageGallery).length, 1)
  assert.equal(fs.existsSync(path.join(root, 'public', 'assets', 'sphere executor icon.png')), true)
  const downloadButton = elements(page, 'button').find((button) => text(button).includes('Download latest release'))
  assert.equal(downloadButton.props.disabled, true)
  assert.equal(downloadButton.props['aria-describedby'], 'sphere-download-status sphere-download-warning')
  assert.equal(downloadButton.props.onClick, undefined)
  assert.match(text(elements(page, 'p').find((item) => item.props.id === 'sphere-download-warning')), /Use at your own risk/)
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

const galleryFiles = [
  ['m1.png', 973, 636, 'Home / Light'],
  ['m2.png', 986, 629, 'Home / Dark'],
  ['m3.png', 988, 632, 'Clients'],
  ['m4.png', 988, 626, 'Accounts'],
  ['m5.png', 992, 640, 'Script hub'],
]

function galleryHarness() {
  const state = []
  const refs = []
  let index = 0
  let refIndex = 0
  const { SphereImageGallery } = load('sphere-executor-page.tsx', {
    ...pageMocks,
    react: {
      ...pageMocks.react,
      useState: (initial) => {
        const position = index++
        if (!(position in state)) state[position] = initial
        return [state[position], (next) => { state[position] = typeof next === 'function' ? next(state[position]) : next }]
      },
      useRef: (initial) => {
        const position = refIndex++
        if (!(position in refs)) refs[position] = { current: initial }
        return refs[position]
      },
    },
  })
  return () => {
    index = 0
    refIndex = 0
    return SphereImageGallery()
  }
}

function galleryStage(gallery) {
  return elements(gallery, 'div').find((element) => element.props.className === 'sphere-gallery-stage')
}

function galleryMain(gallery) {
  return elements(gallery, 'figure').find((element) => element.props.className === 'sphere-gallery-main').props.children
}

function galleryButton(gallery, label) {
  return elements(gallery, 'button').find((button) => button.props['aria-label'] === label)
}

function galleryThumbs(gallery) {
  return elements(gallery, 'div').find((element) => element.props.className === 'sphere-gallery-thumbnails').props.children
}

test('the 3D gallery renders all supplied screenshots, their real sizes and accessible controls', () => {
  const render = galleryHarness()
  const gallery = render()
  const stage = galleryStage(gallery)
  const main = galleryMain(gallery)
  assert.equal(stage.props.tabIndex, 0)
  assert.equal(stage.props['aria-describedby'], 'sphere-gallery-help')
  assert.equal(stage.props['aria-label'], 'Interactive 3D Sphere screenshots')
  assert.equal(main.props.src, '/exeimages/m1.png')
  assert.match(main.props.alt, /light mode/)
  assert.equal(main.props.loading, 'lazy')
  const thumbs = galleryThumbs(gallery)
  assert.deepEqual(Array.from(thumbs, (button) => button.props['aria-label']), galleryFiles.map(([, , , title]) => `View ${title}`))
  assert.deepEqual(Array.from(thumbs, (button) => button.props['aria-pressed']), [true, false, false, false, false])
  for (const [index, [file, width, height]] of galleryFiles.entries()) {
    const image = thumbs[index].props.children[0]
    assert.equal(image.props.src, `/exeimages/${file}`)
    assert.equal(image.props.width, width)
    assert.equal(image.props.height, height)
    assert.equal(image.props.alt, '')
    const data = fs.readFileSync(path.join(root, 'public', 'exeimages', file))
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(data.readUInt32BE(16), width)
    assert.equal(data.readUInt32BE(20), height)
  }
  assert.equal(galleryButton(gallery, 'Reset image angle').props.type, 'button')
  assert.match(text(gallery), /Drag to tilt/)
  assert.match(text(gallery), /Page Up \/ Page Down/)
  const live = elements(gallery, 'p').find((item) => item.props['aria-live'] === 'polite')
  assert.equal(live.props['aria-atomic'], 'true')
  assert.match(text(live), /Home \/ Light 01\s+\/\s+05/)
})

test('the gallery switches screenshots, wraps around, and resets the angle after selection', () => {
  const render = galleryHarness()
  let gallery = render()
  galleryButton(gallery, 'Previous screenshot').props.onClick()
  gallery = render()
  assert.equal(galleryMain(gallery).props.src, '/exeimages/m5.png')
  assert.equal(galleryThumbs(gallery)[4].props['aria-pressed'], true)
  galleryButton(gallery, 'Next screenshot').props.onClick()
  gallery = render()
  assert.equal(galleryMain(gallery).props.src, '/exeimages/m1.png')
  galleryThumbs(gallery)[2].props.onClick()
  gallery = render()
  assert.equal(galleryMain(gallery).props.src, '/exeimages/m3.png')
  assert.match(galleryMain(gallery).props.alt, /attached Roblox client/)
  assert.equal(galleryThumbs(gallery)[2].props['aria-pressed'], true)
  const stage = galleryStage(gallery)
  const prevented = []
  const key = (key) => stage.props.onKeyDown({ key, preventDefault: () => prevented.push(key) })
  key('ArrowRight')
  gallery = render()
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-y'], '3deg')
  key('ArrowUp')
  gallery = render()
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-x'], '3deg')
  key('PageDown')
  gallery = render()
  assert.equal(galleryMain(gallery).props.src, '/exeimages/m4.png')
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-x'], '0deg')
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-y'], '0deg')
  assert.deepEqual(prevented, ['ArrowRight', 'ArrowUp', 'PageDown'])
})

test('the gallery responds to pointer and keyboard tilting with bounds, cancellation, and reset', () => {
  const render = galleryHarness()
  let gallery = render()
  let stage = galleryStage(gallery)
  const pointer = { isPrimary: true, button: 0, pointerId: 3, clientX: 20, clientY: 30, currentTarget: { focus: () => {}, setPointerCapture: (id) => { assert.equal(id, 3) }, hasPointerCapture: () => true, releasePointerCapture: (id) => { assert.equal(id, 3) } } }
  stage.props.onPointerDown({ ...pointer, button: 2 })
  assert.equal(galleryStage(render()).props['data-dragging'], false)
  stage.props.onPointerDown(pointer)
  gallery = render()
  assert.equal(galleryStage(gallery).props['data-dragging'], true)
  stage.props.onPointerMove({ ...pointer, pointerId: 4, clientX: 1000, clientY: -1000 })
  assert.equal(galleryStage(render()).props.style['--sphere-tilt-x'], '0deg')
  stage.props.onPointerMove({ ...pointer, clientX: 200, clientY: -100 })
  gallery = render()
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-y'], '18deg')
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-x'], '18deg')
  stage.props.onPointerUp(pointer)
  gallery = render()
  assert.equal(galleryStage(gallery).props['data-dragging'], false)
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-y'], '18deg')
  galleryButton(gallery, 'Reset image angle').props.onClick()
  gallery = render()
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-y'], '0deg')
  stage = galleryStage(gallery)
  stage.props.onPointerDown(pointer)
  stage.props.onPointerMove({ ...pointer, clientX: -200, clientY: 200 })
  stage.props.onPointerCancel(pointer)
  gallery = render()
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-y'], '-18deg')
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-x'], '-18deg')
  assert.equal(galleryStage(gallery).props['data-dragging'], false)
  stage = galleryStage(gallery)
  stage.props.onKeyDown({ key: 'Escape', preventDefault: () => {} })
  gallery = render()
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-x'], '0deg')
  assert.equal(galleryStage(gallery).props.style['--sphere-tilt-y'], '0deg')
  stage = galleryStage(gallery)
  stage.props.onKeyDown({ key: 'ArrowDown', preventDefault: () => {} })
  assert.equal(galleryStage(render()).props.style['--sphere-tilt-x'], '-3deg')
  stage.props.onKeyDown({ key: 'Home', preventDefault: () => {} })
  assert.equal(galleryStage(render()).props.style['--sphere-tilt-x'], '0deg')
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

test('Sphere renders the configured official URL as the latest download only when enabled', () => {
  const downloadUrl = 'https://scriptsforexe.net/executor/Sphere.exe'
  const confirmations = []
  let proceed = false
  const browser = { location: { hash: '' }, confirm: (message) => { confirmations.push(message); return proceed } }
  const { SphereExecutorPage } = load('sphere-executor-page.tsx', {
    ...pageMocks,
    './sphere-release': { sphereRelease: { version: 'v.1.00.004', downloadUrl, downloadAvailable: true, notes: ['Improved update checking.'] } },
  }, { window: browser })
  const page = SphereExecutorPage()
  const download = elements(page, 'a').find((link) => text(link).includes('Download latest release'))
  assert.equal(download.props.href, downloadUrl)
  assert.equal(download.props.download, 'Sphere.exe')
  assert.equal(download.props['aria-describedby'], 'sphere-download-status sphere-download-warning')
  assert.equal(elements(page, 'button').some((button) => text(button).includes('Download latest release')), false)
  assert.match(text(page), /Latest release available for Windows/)
  assert.match(text(page), /Improved update checking/)
  let prevented = false
  const event = { button: 0, preventDefault: () => { prevented = true } }
  download.props.onClick(event)
  assert.equal(prevented, true)
  assert.match(confirmations[0], /Use at your own risk/)
  assert.match(confirmations[0], /not independently verified/)
  proceed = true
  prevented = false
  download.props.onClick(event)
  assert.equal(prevented, false)
  download.props.onClick({ ...event, ctrlKey: true })
  assert.equal(confirmations.length, 2)
})

test('Sphere enables the bundled download by default and hides the link when explicitly disabled', () => {
  const release = load('sphere-release.ts').sphereRelease
  assert.equal(release.downloadAvailable, true)
  assert.equal(release.downloadUrl, 'https://scriptsforexe.net/executor/Sphere.exe')
  const bundled = path.join(root, 'public', new URL(release.downloadUrl).pathname)
  assert.equal(fs.readFileSync(bundled).subarray(0, 2).toString(), 'MZ')
  const { SphereExecutorPage } = load('sphere-executor-page.tsx', {
    ...pageMocks,
    './sphere-release': { sphereRelease: release },
  })
  const availablePage = SphereExecutorPage()
  assert.equal(elements(availablePage, 'a').some((link) => link.props.href === release.downloadUrl), true)
  assert.match(text(availablePage), /Latest release available for Windows/)
  assert.equal(text(elements(availablePage, 'h3')[0]), release.version)
  const disabled = load('sphere-executor-page.tsx', {
    ...pageMocks,
    './sphere-release': { sphereRelease: { ...release, downloadAvailable: false } },
  }).SphereExecutorPage
  const page = disabled()
  const download = elements(page, 'button').find((button) => text(button).includes('Download latest release'))
  assert.equal(download.props.disabled, true)
  assert.equal(download.props.onClick, undefined)
  assert.equal(elements(page, 'a').some((link) => link.props.href === release.downloadUrl), false)
  assert.match(text(page), /Download not available yet/)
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
  assert.match(text(faq), /Use at your own risk/)
})

test('the version endpoint returns only the published version with public caching and CORS', () => {
  const raw = fs.readFileSync(path.join(root, 'public', 'executor', 'version.json'), 'utf8')
  assert.deepEqual(JSON.parse(raw), { version: 'v.1.00.004' })
  assert.equal(raw.trim(), '{"version":"v.1.00.004"}')
  const release = load('sphere-release.ts').sphereRelease
  assert.equal(release.version, JSON.parse(raw).version)
  assert.equal(release.downloadUrl, 'https://scriptsforexe.net/executor/Sphere.exe')
  const url = new URL(release.downloadUrl)
  assert.equal(url.protocol, 'https:')
  assert.equal(url.username, '')
  assert.equal(url.password, '')
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'))
  const headers = Object.fromEntries(vercel.headers.find((entry) => entry.source === '/executor/version.json').headers.map(({ key, value }) => [key, value]))
  assert.equal(headers['Content-Type'], 'application/json')
  assert.equal(headers['Cache-Control'], 'public, max-age=60')
  assert.equal(headers['Access-Control-Allow-Origin'], '*')
  const downloadHeaders = Object.fromEntries(vercel.headers.find((entry) => entry.source === '/executor/Sphere.exe').headers.map(({ key, value }) => [key, value]))
  assert.equal(downloadHeaders['Content-Type'], 'application/octet-stream')
  assert.equal(downloadHeaders['Content-Disposition'], 'attachment; filename="Sphere.exe"')
})

test('Vite serves the version endpoint as public, cacheable JSON, the executable as an attachment, and the screenshots as PNGs', async () => {
  const { createServer } = await import('vite')
  const server = await createServer({ root, optimizeDeps: { noDiscovery: true, include: [] }, server: { host: '127.0.0.1', port: 0, strictPort: true } })
  try {
    await server.listen()
    const address = server.httpServer.address()
    const response = await fetch(`http://127.0.0.1:${address.port}/executor/version.json`, { headers: { Origin: 'https://example.com' } })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^application\/json(?:;|$)/)
    assert.equal(response.headers.get('cache-control'), 'public, max-age=60')
    assert.equal(response.headers.get('access-control-allow-origin'), '*')
    assert.deepEqual(await response.json(), { version: 'v.1.00.004' })
    const download = await fetch(`http://127.0.0.1:${address.port}/executor/Sphere.exe?release=latest`, { method: 'HEAD' })
    assert.equal(download.status, 200)
    assert.equal(download.headers.get('content-type'), 'application/octet-stream')
    assert.equal(download.headers.get('content-disposition'), 'attachment; filename="Sphere.exe"')
    assert.equal(Number(download.headers.get('content-length')), fs.statSync(path.join(root, 'public', 'executor', 'Sphere.exe')).size)
    for (const [name, width, height] of galleryFiles) {
      const image = await fetch(`http://127.0.0.1:${address.port}/exeimages/${name}`)
      assert.equal(image.status, 200)
      assert.match(image.headers.get('content-type'), /^image\/png(?:;|$)/)
      const data = Buffer.from(await image.arrayBuffer())
      assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
      assert.equal(data.readUInt32BE(16), width)
      assert.equal(data.readUInt32BE(20), height)
    }
  } finally {
    await server.close()
  }
})
