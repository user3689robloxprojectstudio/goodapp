const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

function createHandler(upstream) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'weao-executors', 'index.ts'), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  let handler
  vm.runInNewContext(code, {
    Deno: { serve: (callback) => { handler = callback } },
    fetch: async (_url, options) => {
      assert.equal(options.headers['User-Agent'], 'WEAO-3PService')
      return upstream
    },
    Response, Request, AbortSignal, console,
  })
  return handler
}

test('exposes executor details without exposing unrelated WEAO fields', async () => {
  const upstream = new Response(JSON.stringify([{
    _id: 'example',
    title: 'Example',
    slug: { fullDescription: 'Example description' },
    websitelink: 'https://example.test/',
    discordlink: 'https://discord.test/',
    purchaselink: 'https://purchase.test/',
    uncPercentage: 85,
    suncPercentage: 101,
    decompiler: false,
    sunc: { suncKey: 'not-for-clients' },
  }]))
  const response = await createHandler(upstream)(new Request('https://example.test'))
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(body.executors[0].description, 'Example description')
  assert.equal(body.executors[0].discord, 'https://discord.test/')
  assert.equal(body.executors[0].purchase, 'https://purchase.test/')
  assert.equal(body.executors[0].uncPercentage, 85)
  assert.equal(body.executors[0].suncPercentage, null)
  assert.equal(body.executors[0].decompiler, false)
  assert.equal('sunc' in body.executors[0], false)
})

test('returns null for unavailable optional executor details', async () => {
  const upstream = new Response(JSON.stringify([{ _id: 'example', title: 'Example', slug: null }]))
  const response = await createHandler(upstream)(new Request('https://example.test'))
  const { executors } = await response.json()

  assert.equal(executors[0].description, null)
  assert.equal(executors[0].discord, null)
  assert.equal(executors[0].keySystem, null)
})
