const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

function load(file) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  return code
}

function typing() {
  const context = { exports: {} }
  vm.runInNewContext(load('hero-typing.ts'), context)
  return context.exports
}

function notFound(historyLength) {
  const calls = []
  const context = {
    exports: {},
    window: { location: { pathname: '/missing', assign: (url) => calls.push(url) }, history: { length: historyLength, back: () => calls.push('back') } },
    require: (name) => name === 'react' ? { useEffect() {} } : name === 'react/jsx-runtime' ? require(name) : new Proxy({}, { get: (_, key) => key }),
  }
  vm.runInNewContext(load('App.tsx'), context)
  const page = context.exports.default().type()
  return { page, calls }
}

function elements(element, type) {
  if (!element || typeof element !== 'object') return []
  if (Array.isArray(element)) return element.flatMap((child) => elements(child, type))
  return [...(element.type === type ? [element] : []), ...elements(element.props?.children, type)]
}

test('hero typing erases each phrase and cycles through different phrases', () => {
  const { advanceHeroTyping, heroPhrases, initialHeroTyping } = typing()
  assert.equal(heroPhrases[0], 'made by creators.')
  assert.ok(heroPhrases.length > 1)
  assert.equal(initialHeroTyping.length, heroPhrases[0].length)
  assert.equal(initialHeroTyping.delay, 2000)
  let state = initialHeroTyping
  for (let index = 0; index < heroPhrases.length; index++) {
    while (state.length) state = advanceHeroTyping(state)
    assert.equal(state.index, index)
    assert.equal(state.direction, -1)
    state = advanceHeroTyping(state)
    assert.equal(state.index, (index + 1) % heroPhrases.length)
    assert.equal(state.length, 0)
    assert.equal(state.direction, 1)
    assert.equal(state.delay, 300)
    while (state.length < heroPhrases[state.index].length) state = advanceHeroTyping(state)
    assert.equal(state.direction, -1)
    assert.equal(state.delay, 2000)
  }
  assert.equal(state.index, 0)
})

test('hero reserves room for the longest phrase', () => {
  const { heroPhrases, heroTypingPlaceholder } = typing()
  assert.equal(heroTypingPlaceholder.length, Math.max(...heroPhrases.map((phrase) => phrase.length)))
})

test('404 renders only the error and home/back actions without site chrome', () => {
  const { page } = notFound(2)
  assert.equal(page.type, 'main')
  assert.equal(page.props.className, 'not-found-page')
  assert.equal(elements(page, 'header').length, 0)
  assert.equal(elements(page, 'footer').length, 0)
  assert.equal(elements(page, 'nav').length, 0)
  assert.equal(elements(page, 'h1').length, 1)
  assert.deepEqual(elements(page, 'a').map((element) => element.props.href), ['/home'])
  assert.equal(elements(page, 'button').length, 1)
})

test('404 goes back when possible and otherwise returns home', () => {
  const withHistory = notFound(2)
  elements(withHistory.page, 'button')[0].props.onClick()
  assert.deepEqual(withHistory.calls, ['back'])
  const directVisit = notFound(1)
  elements(directVisit.page, 'button')[0].props.onClick()
  assert.deepEqual(directVisit.calls, ['/home'])
})
