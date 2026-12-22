const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')

test('key lookup only exposes unlisted keys or the owner’s private keys', () => {
  const schema = read('supabase/schema.sql')
  const migration = read('supabase/upgrade-key-uploads.sql')
  for (const sql of [schema, migration]) {
    assert.match(sql, /k\.visibility = 'unlisted' or k\.owner_id = auth\.uid\(\)/)
    assert.match(sql, /revoke all on public\.key_uploads from public, anon, authenticated/)
    assert.match(sql, /grant select, update, delete on public\.key_uploads to authenticated/)
    assert.match(sql, /grant insert on public\.key_uploads to service_role/)
    assert.match(sql, /grant execute on function public\.get_key_upload\(uuid(?:, uuid)?\) to anon, authenticated/)
    assert.match(sql, /using \(owner_id = auth\.uid\(\) and public\.can_use_account\(\)\)/)
    assert.match(sql, /visibility in \('unlisted', 'private'\)/)
  }
})

test('key steps are server-gated in order and cannot reveal the key early', () => {
  for (const sql of [read('supabase/schema.sql'), read('supabase/upgrade-key-steps.sql')]) {
    assert.match(sql, /coalesce\(p\.completed_steps, 0\) >= jsonb_array_length\(k\.key_steps\) then k\.key_value else null/)
    assert.match(sql, /progress\.completed_steps <> \$3 then raise exception 'Complete the previous steps first\.'/)
    assert.match(sql, /progress\.started_step is distinct from \$3/)
    assert.match(sql, /now\(\) < progress\.started_at \+ \(step_seconds \* interval '1 second'\)/)
    assert.match(sql, /revoke all on public\.key_upload_progress from public, anon, authenticated/)
    assert.match(sql, /old\.key_steps is distinct from new\.key_steps or old\.key_value is distinct from new\.key_value/)
    assert.match(sql, /p\.visitor_token = \$2/)
    assert.match(sql, /where p\.key_id = \$1 and p\.visitor_token = \$2/)
    assert.doesNotMatch(sql, /where key_id = target_key_id and visitor_token/)
    assert.match(sql, /on conflict on constraint key_upload_progress_pkey do nothing/)
    assert.doesNotMatch(sql, /on conflict \(key_id, visitor_token\)/)
  }
})

test('key step URLs and countdowns are validated', () => {
  const source = read('src/key-steps.ts')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const context = { exports: {}, URL, Date, Number, Math }
  vm.runInNewContext(code, context)
  const { normalizeKeySteps, keyStepSecondsRemaining } = context.exports
  const valid = { title: ' Visit site ', url: 'https://example.com', seconds: 10 }
  assert.equal(normalizeKeySteps([valid])[0].title, 'Visit site')
  assert.equal(normalizeKeySteps([]).length, 0)
  for (const invalid of [
    [{ ...valid, url: 'javascript:alert(1)' }], [{ ...valid, url: 'https://user:pass@example.com' }],
    [{ ...valid, seconds: 1 }], [{ ...valid, title: ' ' }], Array(6).fill(valid),
  ]) assert.equal(normalizeKeySteps(invalid), null)
  assert.equal(keyStepSecondsRemaining(null), 0)
  assert.equal(keyStepSecondsRemaining('2026-01-01T00:00:10Z', Date.parse('2026-01-01T00:00:01Z')), 9)
  assert.equal(keyStepSecondsRemaining('2026-01-01T00:00:10Z', Date.parse('2026-01-01T00:00:11Z')), 0)
})

test('key pages are routed, noindexed, and kept out of discovery', () => {
  const config = JSON.parse(read('vercel.json'))
  assert.ok(config.rewrites.some((rule) => rule.source === '/key' && rule.destination === '/key.html'))
  assert.ok(config.rewrites.some((rule) => rule.source === '/upload-key' && rule.destination === '/upload-key.html'))
  assert.ok(config.headers.some((rule) => rule.source.includes('upload-key') && rule.headers.some((header) => header.value === 'noindex, nofollow')))
  for (const page of ['key.html', 'upload-key.html']) assert.match(read(page), /name="robots" content="noindex, nofollow"/)
  assert.match(read('src/main.tsx'), /page === 'key' \? <KeyDetailPage \/>/)
  assert.match(read('src/main.tsx'), /page === 'upload-key'/)
  assert.match(read('src/App.tsx'), /from\('scripts'\)[\s\S]*?\.eq\('visibility', 'public'\)/)
  assert.doesNotMatch(read('src/App.tsx'), /from\('key_uploads'\)/)
  assert.equal((read('src/key-pages.tsx').match(/<PageFrame current="(?:key|upload-key)" hideChrome>/g) ?? []).length, 2)
  assert.match(read('src/pages.tsx'), /!\s*hideChrome && <header/)
  assert.match(read('src/pages.tsx'), /!\s*hideChrome && <footer/)
})

test('explains when an older publishing function does not support keys', () => {
  const source = read('src/key-pages.tsx')
  assert.match(source, /One or more script details are invalid\./)
  assert.match(source, /Key publishing is unavailable on the server\. An administrator needs to redeploy the publish-script Supabase Edge Function\./)
})
