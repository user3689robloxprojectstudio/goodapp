const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

function createHandler() {
  const source = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'publish-script', 'index.ts'), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  let handler
  const inserted = []
  const user = {
    auth: { getUser: async () => ({ data: { user: { id: 'user-id' } }, error: null }) },
    rpc: async () => ({ data: true, error: null }),
  }
  const admin = {
    from: () => ({ insert: async (value) => { inserted.push(value); return { error: null } } }),
  }
  vm.runInNewContext(code, {
    require: () => ({ createClient: (_url, key) => key === 'service-key' ? admin : user }),
    exports: {},
    Deno: {
      serve: (callback) => { handler = callback },
      env: { get: (name) => ({
        SUPABASE_URL: 'https://project.example',
        SUPABASE_ANON_KEY: 'anon-key',
        SUPABASE_SERVICE_ROLE_KEY: 'service-key',
        TURNSTILE_SECRET_KEY: 'secret',
      })[name] },
    },
    fetch: async () => new Response(JSON.stringify({ success: true, hostname: 'site.example' })),
    Request, Response, URL, URLSearchParams, console,
  })
  return { handler, inserted }
}

function payload(overrides = {}) {
  return {
    captchaToken: 'token',
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Test script',
    game_name: 'Universal',
    is_universal: true,
    game_id: null,
    game_url: null,
    game_icon_url: null,
    has_key_system: false,
    key_type: 'free',
    description: 'A sufficiently long description.',
    source_code: 'print("hello")',
    category_id: '22222222-2222-4222-8222-222222222222',
    visibility: 'public',
    thumbnail_url: null,
    video_url: null,
    ...overrides,
  }
}

function request(body) {
  return new Request('https://project.example/functions/v1/publish-script', {
    method: 'POST',
    headers: { Authorization: 'Bearer test', Origin: 'https://site.example', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('publishes a universal script without game metadata', async () => {
  const { handler, inserted } = createHandler()
  const response = await handler(request(payload()))
  assert.equal(response.status, 200)
  assert.equal(inserted[0].is_universal, true)
  assert.equal(inserted[0].game_name, 'Universal')
  assert.equal(inserted[0].game_id, null)
})

test('rejects universal scripts with game metadata and non-universal scripts without a game', async () => {
  const { handler, inserted } = createHandler()
  const universal = await handler(request(payload({ game_id: '123' })))
  const specific = await handler(request(payload({ is_universal: false })))
  assert.equal(universal.status, 400)
  assert.equal(specific.status, 400)
  assert.equal(inserted.length, 0)
})

test('continues to accept game-specific uploads without the new flag', async () => {
  const { handler, inserted } = createHandler()
  const game = payload({ is_universal: undefined, game_name: 'Example game', game_id: '123', game_url: 'https://www.roblox.com/games/123/' })
  const response = await handler(request(game))
  assert.equal(response.status, 200)
  assert.equal(inserted[0].is_universal, false)
  assert.equal(inserted[0].game_id, '123')
})
