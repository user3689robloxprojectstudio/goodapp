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
}

test('Sphere renders an accessible coming-soon page using its own icon and Python/API details', () => {
  const { SphereExecutorPage } = load('sphere-executor-page.tsx', pageMocks)
  const page = SphereExecutorPage()
  assert.equal(page.type, 'page-frame')
  assert.equal(page.props.current, 'sphere')
  const heading = elements(page, 'h1')[0]
  assert.equal(heading.props.id, 'sphere-title')
  assert.equal(text(heading), 'Meet  Sphere.')
  assert.match(text(page), /Coming soon/)
  assert.match(text(page), /Python-based main interface/)
  assert.match(text(page), /WeAreDevsAPI/)
  assert.match(text(page), /No release date or download is available yet/)
  assert.match(text(page), /not a live session/)
  const images = elements(page, 'img')
  assert.ok(images.length >= 2)
  assert.ok(images.every((image) => image.props.src === '/assets/sphere%20executor%20icon.png'))
  assert.equal(fs.existsSync(path.join(root, 'public', 'assets', 'sphere executor icon.png')), true)
  assert.equal(elements(page, 'button').length, 0)
  assert.ok(elements(page, 'a').some((link) => link.props.href === '/executors'))
  assert.ok(elements(page, 'a').some((link) => link.props.href === '#sphere-preview'))
  assert.ok(elements(page, 'section').some((section) => section.props.id === 'sphere-preview'))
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
  assert.match(html, /Sphere Executor — Coming Soon/)
  assert.ok(vercel.rewrites.some((entry) => entry.source === '/executor' && entry.destination === '/executor.html'))
})
