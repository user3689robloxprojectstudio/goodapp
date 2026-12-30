const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

function elements(element, type) {
  if (!element || typeof element !== 'object') return []
  if (Array.isArray(element)) return element.flatMap((child) => elements(child, type))
  return [...(element.type === type ? [element] : []), ...elements(element.props?.children, type)]
}

function text(element) {
  if (typeof element === 'string' || typeof element === 'number') return String(element)
  if (Array.isArray(element)) return element.map(text).join('')
  return element && typeof element === 'object' ? text(element.props?.children) : ''
}

async function adminPage(scripts) {
  const state = []
  const queries = []
  let cursor = 0
  let effect
  const result = (data) => ({ data, error: null, count: data.length })
  const db = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'admin' } } }, error: null }) },
    from(table) {
      const query = { table }
      queries.push(query)
      return {
        select(columns) { query.columns = columns; return this },
        eq(key, value) { query[key] = value; return this },
        order(key, value) { query.order = [key, value.ascending]; return this },
        limit(value) {
          query.limit = value
          return Promise.resolve(result(table === 'scripts' ? scripts : []))
        },
        single() { return Promise.resolve(result({ role: 'admin' })) },
      }
    },
    rpc: async () => result([{ total_views: 0, open_reports: 0 }]),
  }
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'pages.tsx'), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const mocks = {
    react: {
      useState(initial) {
        const index = cursor++
        if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial
        return [state[index], (value) => { state[index] = value }]
      },
      useEffect(callback) { effect = callback },
    },
    'react/jsx-runtime': require('react/jsx-runtime'),
    'lucide-react': new Proxy({}, { get: (_, key) => key }),
    './supabase': { supabase: db, isSupabaseConfigured: true },
  }
  const context = { exports: {}, require: (name) => mocks[name] ?? {}, window: {} }
  vm.runInNewContext(code, context)
  const render = () => { cursor = 0; return context.exports.AdminPage() }
  render()
  effect()
  await new Promise((resolve) => setImmediate(resolve))
  return { page: render(), queries }
}

test('admin scripts show Public or Private independently from moderation status', async () => {
  const scripts = [
    ['public', 'active', 'public'],
    ['private /script?', 'active', 'private'],
    ['hidden-public', 'banned', 'public'],
    ['hidden-private', 'banned', 'private'],
  ].map(([id, moderation_status, visibility]) => ({
    id, title: id, moderation_status, visibility, game_name: 'Game', views: 12, featured: false, thumbnail_url: null, created_at: '2026-01-01',
  }))
  const { page, queries } = await adminPage(scripts)
  const query = queries.find((entry) => entry.table === 'scripts')
  assert.ok(query.columns.split(',').includes('visibility'))
  assert.equal(query.visibility, undefined)
  const rows = elements(page, 'article').filter((article) => article.props.className === 'admin-table-row')
  assert.equal(rows.length, 4)
  for (const [index, script] of scripts.entries()) {
    const row = rows[index]
    const visibility = elements(row, 'span').find((span) => span.props.className === 'admin-script-visibility')
    assert.equal(text(visibility), script.visibility === 'private' ? 'Private' : 'Public')
    const hidden = elements(row, 'span').find((span) => span.props.className === 'admin-script-hidden')
    assert.equal(hidden ? text(hidden) : null, script.moderation_status === 'banned' ? 'Hidden' : null)
    assert.match(text(elements(row, 'small')[0]), /Game · 12 views/)
    assert.doesNotMatch(text(row), /Public status/)
    assert.ok(elements(row, 'button').some((button) => text(button) === (script.moderation_status === 'banned' ? 'Restore' : 'Hide')))
    const link = elements(row, 'a').find((anchor) => anchor.props.className === 'page-secondary-link')
    if (script.visibility === 'private') {
      assert.equal(link.props.href, `/script?id=${encodeURIComponent(script.id)}`)
      assert.equal(link.props['aria-label'], `View private script: ${script.title}`)
      assert.equal(text(link), 'View script ')
    } else {
      assert.equal(link, undefined)
    }
  }
})
