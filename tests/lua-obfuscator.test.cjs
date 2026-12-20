const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

function loadObfuscator() {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'lua-obfuscator.ts'), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const math = Object.create(Math)
  math.random = () => 0
  const context = { exports: {}, TextEncoder, Math: math }
  vm.runInNewContext(code, context)
  return context.exports.obfuscateLua
}

test('encodes the original Lua bytes and retains the loader', () => {
  const obfuscate = loadObfuscator()
  for (const source of ['  print("hello")\n', 'print("héllo 🌟")\n-- café']) {
    const output = obfuscate(source)
    const payload = output.match(/local lIIllI_\w+ = "((?:\\x[0-9a-f]{2})+)"/)
    assert.ok(payload)
    const bytes = [...payload[1].matchAll(/\\x([0-9a-f]{2})/g)].map((match) => parseInt(match[1], 16))
    assert.equal(Buffer.from(bytes).toString('utf8'), source)
    assert.match(output, /loadstring or \(getgenv and getgenv\(\)\.loadstring\)/)
    assert.match(output, /local success, executionTarget = pcall\(/)
    assert.match(output, /executionTarget\(\)/)
    const names = [...output.matchAll(/local (lIIllI_\w+)/g)].map((match) => match[1])
    assert.equal(new Set(names).size, 3)
  }
})

test('rejects empty or whitespace-only input', () => {
  const obfuscate = loadObfuscator()
  assert.throws(() => obfuscate(''), /paste some Lua code/i)
  assert.throws(() => obfuscate(' \n\t'), /paste some Lua code/i)
})
