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

async function adminPage(scripts, { confirmation = true, rpcError = null } = {}) {
  const state = []
  const queries = []
  const rpcCalls = []
  const confirmations = []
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
        return [state[index], (value) => { state[index] = typeof value === 'function' ? value(state[index]) : value }]
      },
      useEffect(callback) { effect = callback },
    },
    'react/jsx-runtime': require('react/jsx-runtime'),
    'lucide-react': new Proxy({}, { get: (_, key) => key }),
    './supabase': { supabase: db, isSupabaseConfigured: true, explainSupabaseError: (error) => error.message },
  }
  db.rpc = async (name, params) => {
    rpcCalls.push({ name, params })
    return name === 'admin_dashboard_stats' ? result([{ total_views: 0, open_reports: 0 }]) : { data: null, error: rpcError }
  }
  const context = { exports: {}, require: (name) => mocks[name] ?? {}, window: { confirm: (message) => { confirmations.push(message); return confirmation } } }
  vm.runInNewContext(code, context)
  const render = () => { cursor = 0; return context.exports.AdminPage() }
  render()
  effect()
  await new Promise((resolve) => setImmediate(resolve))
  return { page: render(), render, queries, rpcCalls, confirmations }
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

test('admins can send a private script note after a script has already been deleted', async () => {
  const { page, render, rpcCalls } = await adminPage([])
  const section = elements(page, 'section').find((item) => item.props.id === 'script-note')
  assert.match(text(section), /even if you already deleted their script/)
  const fields = elements(section, 'input')
  const textarea = elements(section, 'textarea')[0]
  assert.equal(fields[0].props.required, true)
  assert.equal(fields[1].props.required, undefined)
  assert.equal(fields[1].props.maxLength, 100)
  assert.equal(textarea.props.maxLength, 2000)
  assert.match(textarea.props.value, /Thanks for sharing your script/)
  assert.match(textarea.props.value, /If it wasn’t working as expected/)
  fields[0].props.onChange({ target: { value: '  Creator  ' } })
  fields[1].props.onChange({ target: { value: '  Deleted script  ' } })
  textarea.props.onChange({ target: { value: '  Please update it when you can. Thanks!  ' } })
  const form = elements(render(), 'form').find((item) => elements(item, 'button').some((button) => text(button).includes('Send private note')))
  let prevented = false
  await form.props.onSubmit({ preventDefault: () => { prevented = true } })
  assert.equal(prevented, true)
  assert.equal(rpcCalls.filter((call) => call.name === 'admin_send_script_note').length, 1)
  const call = rpcCalls.find((item) => item.name === 'admin_send_script_note')
  assert.equal(call.params.target_username, 'Creator')
  assert.equal(call.params.script_title, 'Deleted script')
  assert.equal(call.params.note, 'Please update it when you can. Thanks!')
  assert.match(text(elements(render(), 'section').find((item) => item.props.id === 'script-note')), /sent to Creator/)
})

test('script note errors are surfaced and the default note is not sent with an empty username', async () => {
  const { page, render, rpcCalls } = await adminPage([], { rpcError: { message: 'No creator was found with that username.' } })
  const section = elements(page, 'section').find((item) => item.props.id === 'script-note')
  const form = elements(section, 'form')[0]
  await form.props.onSubmit({ preventDefault() {} })
  assert.equal(rpcCalls.some((call) => call.name === 'admin_send_script_note'), false)
  assert.match(text(elements(render(), 'section').find((item) => item.props.id === 'script-note')), /Enter a creator username/)
  elements(render(), 'input').find((item) => item.props.placeholder === 'Exact username').props.onChange({ target: { value: 'missing' } })
  await elements(render(), 'form').find((item) => elements(item, 'button').some((button) => text(button).includes('Send private note'))).props.onSubmit({ preventDefault() {} })
  assert.match(text(elements(render(), 'section').find((item) => item.props.id === 'script-note')), /No creator was found/)
})

test('admin script deletion sends the note atomically and cancellation does not delete anything', async () => {
  const script = { id: 'script-id', title: 'Broken script', moderation_status: 'active', visibility: 'public', game_name: 'Game', views: 0, featured: false, thumbnail_url: null, created_at: '2026-01-01' }
  const { page, confirmations, rpcCalls } = await adminPage([script])
  const row = elements(page, 'article').find((item) => item.props.className === 'admin-table-row')
  const button = elements(row, 'button').find((item) => text(item).includes('Delete'))
  await button.props.onClick()
  assert.match(confirmations[0], /send its creator a polite private note/)
  assert.equal(rpcCalls.find((call) => call.name === 'admin_delete_script').params.target_script_id, 'script-id')
  assert.equal(rpcCalls.some((call) => call.name === 'admin_send_script_note'), false)
  const canceled = await adminPage([script], { confirmation: false })
  const canceledRow = elements(canceled.page, 'article').find((item) => item.props.className === 'admin-table-row')
  await elements(canceledRow, 'button').find((item) => text(item).includes('Delete')).props.onClick()
  assert.equal(canceled.rpcCalls.some((call) => call.name === 'admin_delete_script'), false)
})

test('script notes are private and existing creators can acknowledge them; deletion and delivery share a transaction', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'upgrade-script-creator-notes.sql'), 'utf8')
  const schema = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'schema.sql'), 'utf8')
  const guard = fs.readFileSync(path.join(__dirname, '..', 'src', 'SiteModerationGuard.tsx'), 'utf8')
  assert.match(migration, /kind text not null default 'encouragement'/)
  assert.match(migration, /kind in \('encouragement', 'script_note'\)/)
  assert.match(migration, /script_title text/)
  assert.match(migration, /lower\(username\) = lower\(target_username\)/)
  assert.match(migration, /not public\.is_admin\(\)/)
  assert.match(migration, /values \(creator_id, auth\.uid\(\), note, 'script_note', script_title\)/)
  assert.match(migration, /for update of s;[\s\S]*perform public\.admin_send_script_note\(script_row\.username, script_row\.title,[\s\S]*delete from public\.scripts where id = script_row\.id/)
  assert.match(migration, /revoke all on function public\.admin_send_script_note\(text, text, text\) from public, anon;[\s\S]*grant execute on function public\.admin_send_script_note\(text, text, text\) to authenticated/)
  assert.match(migration, /revoke all on function public\.admin_delete_script\(uuid\) from public, anon;[\s\S]*grant execute on function public\.admin_delete_script\(uuid\) to authenticated/)
  assert.match(schema, /Users read own positive messages[\s\S]*using \(\(user_id = auth\.uid\(\) and public\.can_use_account\(\)\) or public\.is_admin\(\)\)/)
  for (const fn of ['admin_send_script_note', 'admin_delete_script']) {
    const definition = new RegExp(`create or replace function public\\.${fn}\\([\\s\\S]*?\\$\\$;`)
    assert.equal(migration.match(definition)[0], schema.match(definition)[0])
  }
  assert.match(guard, /select\('id,message,kind,script_title,created_at'\)/)
  assert.match(guard, /kind === 'script_note' \? 'A note about your script' : 'We appreciate you'/)
  assert.match(guard, /acknowledge_user_good_message/)
})
