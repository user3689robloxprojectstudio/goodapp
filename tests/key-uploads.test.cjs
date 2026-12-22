const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')

test('key lookup only exposes unlisted keys or the owner’s private keys', () => {
  const schema = read('supabase/schema.sql')
  const migration = read('supabase/upgrade-key-uploads.sql')
  for (const sql of [schema, migration]) {
    assert.match(sql, /k\.visibility = 'unlisted' or k\.owner_id = auth\.uid\(\)/)
    assert.match(sql, /revoke all on public\.key_uploads from public, anon, authenticated/)
    assert.match(sql, /grant select, update, delete on public\.key_uploads to authenticated/)
    assert.match(sql, /grant insert on public\.key_uploads to service_role/)
    assert.match(sql, /grant execute on function public\.get_key_upload\(uuid\) to anon, authenticated/)
    assert.match(sql, /using \(owner_id = auth\.uid\(\) and public\.can_use_account\(\)\)/)
    assert.match(sql, /visibility in \('unlisted', 'private'\)/)
  }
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
})

test('explains when an older publishing function does not support keys', () => {
  const source = read('src/key-pages.tsx')
  assert.match(source, /One or more script details are invalid\./)
  assert.match(source, /Key publishing is unavailable on the server\. An administrator needs to redeploy the publish-script Supabase Edge Function\./)
})
