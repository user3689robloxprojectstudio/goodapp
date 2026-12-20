const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

function createHandler(upstream) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'weao-versions', 'index.ts'), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  let handler
  let requests = 0
  vm.runInNewContext(code, {
    Deno: { serve: (callback) => { handler = callback } },
    fetch: async (url, options) => {
      requests++
      assert.equal(url, 'https://weao.xyz/api/versions/current')
      assert.equal(options.headers['User-Agent'], 'WEAO-3PService')
      return upstream()
    },
    Response, Request, AbortSignal, console,
  })
  return { handler, requests: () => requests }
}

test('returns versions and caches a successful response', async () => {
  const service = createHandler(() => new Response(JSON.stringify({
    Windows: 'version-windows',
    Mac: 'version-mac',
    Android: '2.1',
    iOS: '2.2',
    WindowsResponse: { ignored: true },
  })))
  const first = await service.handler(new Request('https://example.test'))
  const second = await service.handler(new Request('https://example.test'))

  assert.deepEqual((await first.json()).versions, { Windows: 'version-windows', Mac: 'version-mac', Android: '2.1', iOS: '2.2' })
  assert.equal(second.status, 200)
  assert.equal(service.requests(), 1)
})

test('reports rate limits and invalid version data without caching failures', async () => {
  let attempts = 0
  const service = createHandler(() => {
    attempts++
    return attempts === 1 ? new Response('{}', { status: 429 }) : new Response('{}')
  })
  const limited = await service.handler(new Request('https://example.test'))
  const invalid = await service.handler(new Request('https://example.test'))

  assert.equal(limited.status, 429)
  assert.equal(invalid.status, 502)
  assert.equal(service.requests(), 2)
})
