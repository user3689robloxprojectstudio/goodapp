const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const root = path.join(__dirname, '..')

test('HTML entry points reference an existing favicon in their head', () => {
  const pages = fs.readdirSync(root).filter((file) => file.endsWith('.html'))
  assert.ok(pages.includes('index.html'))
  assert.ok(pages.includes('404.html'))

  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8')
    const head = html.match(/<head>([\s\S]*?)<\/head>/i)?.[1] ?? ''
    const icons = [...head.matchAll(/<link\b[^>]*>/gi)]
      .map(([tag]) => tag)
      .filter((tag) => /\brel="icon"/i.test(tag))

    assert.equal(icons.length, 1, page)
    if (page === 'executor.html') {
      assert.match(icons[0], /\btype="image\/png"/i, page)
      assert.match(icons[0], /\bhref="\/assets\/sphere%20executor%20icon\.png"/i, page)
      assert.equal(fs.existsSync(path.join(root, 'public', 'assets', 'sphere executor icon.png')), true)
    } else {
      assert.match(icons[0], /\btype="image\/svg\+xml"/i, page)
      assert.match(icons[0], /\bhref="\/assets\/brand-icon\.svg"/i, page)
    }
  }

  const icon = fs.readFileSync(path.join(root, 'public', 'assets', 'brand-icon.svg'), 'utf8')
  assert.match(icon, /<svg\b[^>]*\bviewBox="[^"]+"/i)
})
