const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

function dashboard() {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'dashboard-data.ts'), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const context = { exports: {}, require: () => ({ explainSupabaseError: (error) => error.message }) }
  vm.runInNewContext(code, context)
  return context.exports
}

function script(id, views, visibility = 'public', moderation_status = 'active', created_at = '2026-01-01') {
  return { id, title: `Script ${id}`, game_name: 'Game', views, visibility, moderation_status, created_at }
}

function client(scripts, likes) {
  const calls = []
  return {
    calls,
    from(table) {
      const filters = {}
      const query = {
        select(columns) { filters.columns = columns; return this },
        eq(key, value) { filters[key] = value; return this },
        in(key, value) { filters[key] = value; return this },
        order(key, options) { (filters.order ??= []).push([key, options?.ascending]); return this },
        range(start, end) {
          calls.push({ table, ...filters, start, end })
          if (table === 'scripts') return Promise.resolve({ data: scripts.slice(start, end + 1), error: null })
          if (likes instanceof Error) return Promise.resolve({ data: null, error: likes })
          return Promise.resolve({ data: likes.filter((like) => filters.script_id.includes(like.script_id)).slice(start, end + 1), error: null })
        },
      }
      return query
    },
  }
}

test('creator metrics include private and hidden scripts and only count supplied positive likes', () => {
  const { creatorScriptMetrics } = dashboard()
  const scripts = [script('a', 8), script('b', 3, 'private'), script('c', 4, 'public', 'banned')]
  const metrics = creatorScriptMetrics({ scripts, likesByScript: { a: 2, b: 1 } })
  assert.equal(metrics.uploads, 3)
  assert.equal(metrics.publicUploads, 1)
  assert.equal(metrics.privateUploads, 1)
  assert.equal(metrics.hiddenUploads, 1)
  assert.equal(metrics.views, 15)
  assert.equal(metrics.likes, 3)
  assert.equal(creatorScriptMetrics({ scripts: [], likesByScript: {} }).views, 0)
})

test('analytics ranks by views then likes then newest without changing recent upload order', () => {
  const { rankCreatorScripts } = dashboard()
  const scripts = [script('older', 4, 'public', 'active', '2026-01-01'), script('low', 1), script('newer', 4, 'public', 'active', '2026-02-01'), script('top', 10)]
  const ranked = rankCreatorScripts({ scripts, likesByScript: { older: 2, low: 15 } })
  assert.deepEqual(Array.from(ranked, (item) => item.id), ['top', 'older', 'newer', 'low'])
  assert.deepEqual(Array.from(scripts, (item) => item.id), ['older', 'low', 'newer', 'top'])
})

test('uploads search titles and games and filter public, private, and hidden scripts', () => {
  const { filterCreatorScripts } = dashboard()
  const scripts = [script('public', 1), { ...script('private', 1, 'private'), game_name: 'Special Game' }, script('hidden', 1, 'public', 'banned')]
  assert.deepEqual(Array.from(filterCreatorScripts(scripts, '  SPECIAL  ', 'all'), (item) => item.id), ['private'])
  assert.deepEqual(Array.from(filterCreatorScripts(scripts, 'script', 'public'), (item) => item.id), ['public'])
  assert.deepEqual(Array.from(filterCreatorScripts(scripts, '', 'private'), (item) => item.id), ['private'])
  assert.deepEqual(Array.from(filterCreatorScripts(scripts, '', 'hidden'), (item) => item.id), ['hidden'])
  assert.equal(filterCreatorScripts(scripts, 'missing', 'all').length, 0)
})

test('loads all owned scripts and paginated likes for analytics without fetching unrelated scripts', async () => {
  const { loadCreatorScripts } = dashboard()
  const scripts = Array.from({ length: 501 }, (_, index) => script(String(index), index))
  const likes = Array.from({ length: 501 }, () => ({ script_id: '0' }))
  const db = client(scripts, likes)
  const data = await loadCreatorScripts(db, 'owner')
  assert.equal(data.scripts.length, 501)
  assert.equal(data.likesByScript['0'], 501)
  assert.equal(data.likesByScript['500'], undefined)
  const ownCalls = db.calls.filter((call) => call.table === 'scripts')
  assert.equal(ownCalls.length, 2)
  assert.ok(ownCalls.every((call) => call.author_id === 'owner'))
  assert.deepEqual(Array.from(ownCalls, (call) => [call.start, call.end]), [[0, 499], [500, 999]])
  const likeCalls = db.calls.filter((call) => call.table === 'script_likes')
  assert.ok(likeCalls.every((call) => call.value === 1))
  assert.ok(likeCalls.some((call) => call.start === 500))
  assert.ok(likeCalls.every((call) => call.script_id.length <= 100))
})

test('surfaces like-loading failures and does not query likes for an empty account', async () => {
  const { loadCreatorScripts } = dashboard()
  const empty = client([], [])
  assert.equal((await loadCreatorScripts(empty, 'owner')).scripts.length, 0)
  assert.equal(empty.calls.length, 1)
  await assert.rejects(loadCreatorScripts(client([script('a', 0)], new Error('likes unavailable')), 'owner'), /likes unavailable/)
})

test('new dashboard routes are wired to HTML entries and hosted rewrites', () => {
  const root = path.join(__dirname, '..')
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'))
  const vite = fs.readFileSync(path.join(root, 'vite.config.ts'), 'utf8')
  const app = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8')
  for (const route of ['settings', 'uploads', 'analytics']) {
    assert.ok(config.rewrites.some((rewrite) => rewrite.source === `/${route}` && rewrite.destination === `/${route}.html`))
    assert.ok(vite.includes(`resolve(root, '${route}.html')`))
    assert.ok(app.includes(`section="${route}"`))
    assert.ok(fs.readFileSync(path.join(root, `${route}.html`), 'utf8').includes('/src/main.tsx'))
  }
})
