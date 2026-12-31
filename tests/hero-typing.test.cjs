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

function home(pathname) {
  const states = []
  let stateIndex = 0
  const context = {
    exports: {},
    window: { location: { pathname, search: '' } },
    URLSearchParams,
    require: (name) => {
      if (name === 'react') return {
        useEffect() {},
        useMemo: (callback) => callback(),
        useState: (initial) => {
          const index = stateIndex++
          if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial
          return [states[index], (value) => { states[index] = value }]
        },
      }
      if (name === 'react/jsx-runtime') return require(name)
      if (name === './hero-typing') return typing()
      if (name === './supabase') return { supabase: null, isSupabaseConfigured: false }
      if (name === './pages') return { useIsAdmin: () => false }
      return new Proxy({}, { get: (_, key) => key })
    },
  }
  vm.runInNewContext(load('App.tsx'), context)
  return () => {
    stateIndex = 0
    const page = context.exports.default()
    return page.type(page.props)
  }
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

test('home and explore keep the normal hero without Christmas decorations', () => {
  for (const pathname of ['/', '/explore']) {
    const page = home(pathname)()
    const hero = elements(page, 'section').find((section) => section.props.className === 'hero')
    assert.ok(hero)
    assert.ok(elements(hero, 'h1').some((heading) => heading.props['aria-label'] === 'Roblox scripts, made by creators.'))
    assert.ok(elements(hero, 'form').some((form) => form.props.className.includes('hero-search')))
    assert.equal(elements(hero, 'div').some((element) => element.props.className === 'holiday-greeting'), false)
  }
  const styles = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8')
  assert.doesNotMatch(styles, /holiday-greeting|santa-hat|\.topbar::after|\.standalone-header::after/)
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'public', 'assets', 'santa-hat.svg')), false)
})

test('home and explore show decorative 2027 fireworks and a working pause control', () => {
  for (const pathname of ['/', '/home', '/explore']) {
    const render = home(pathname)
    const hero = () => elements(render(), 'section').find((section) => section.props.className === 'hero')
    const fireworks = () => elements(hero(), 'div').find((element) => element.props.className.startsWith('new-year-fireworks'))
    const button = () => elements(hero(), 'button').find((element) => element.props.className === 'new-year-motion')
    const greeting = elements(hero(), 'span').find((element) => element.props.className === 'new-year-greeting')
    assert.deepEqual(elements(greeting, 'strong').map((element) => element.props.children), ['2027!'])
    assert.equal(greeting.props.children.filter((child) => typeof child === 'string').join('').trim(), 'Happy New Year')
    assert.equal(fireworks().props['aria-hidden'], 'true')
    assert.equal(elements(fireworks(), 'i').length, 72)
    assert.equal(button().props.type, 'button')
    assert.equal(button().props.children.includes('Pause fireworks'), true)
    button().props.onClick()
    assert.equal(fireworks().props.className, 'new-year-fireworks is-paused')
    assert.equal(button().props.children.includes('Play fireworks'), true)
    button().props.onClick()
    assert.equal(fireworks().props.className, 'new-year-fireworks')
    assert.equal(button().props.children.includes('Pause fireworks'), true)
  }
})

test('fireworks have a static reduced-motion alternative and responsive sizing', () => {
  const styles = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles.css'), 'utf8')
  assert.match(styles, /@keyframes new-year-ray/)
  assert.match(styles, /@keyframes new-year-flash/)
  assert.match(styles, /\.new-year-fireworks\.is-paused \.new-year-ray, \.new-year-fireworks\.is-paused \.new-year-burst::after \{ animation-play-state: paused; \}/)
  assert.match(styles, /@media \(max-width: 520px\) \{\s*\.new-year-celebration/)
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\) \{\s*\.new-year-motion \{ display: none; \}/)
  assert.match(styles, /\.new-year-ray \{ opacity: \.65; transform: rotate\(var\(--ray\)\) scale\(\.8\); animation: none !important; \}/)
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
