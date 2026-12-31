/**
 * Headless smoke test for the dsh-chat-search client module.
 *
 * Loads client.js with a minimal React hook runtime and a fake Cordis context, then
 * exercises the real components: the sidebar panel (registration, search, grouping) and the
 * global page (registrations, scope chips, result tree, click-through).
 *
 * Run: node test/client.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const file = path.join(here, '..', 'client.js')
const code = fs.readFileSync(file, 'utf8')
/* The version badge is asserted against the build marker, so a release bump needs no test edit. */
const buildVersion = 'v' + ((code.match(/const BUILD = 'v(\d+\.\d+\.\d+)'/) || [])[1] || '')

let moduleDef = null
const storageData = new Map()
globalThis.window = {
  __ModuleLoader__: { load: (def) => { moduleDef = def } },
  localStorage: {
    getItem: (key) => (storageData.has(key) ? storageData.get(key) : null),
    setItem: (key, value) => {
      storageData.set(key, String(value))
    },
    removeItem: (key) => {
      storageData.delete(key)
    },
  },
}
new Function('window', code)(globalThis.window)

// #region minimal DOM ----------------------------------------------------------

globalThis.document = {
  baseURI: 'http://dsh.test/',
  head: { appendChild() {} },
  body: {},
  documentElement: {},
  createElement: () => ({ dataset: {}, textContent: '', remove() {} }),
  createRange: () => ({ setStart() {}, setEnd() {}, getBoundingClientRect: () => ({ top: 0, height: 0 }) }),
  createTreeWalker: () => ({ nextNode: () => null }),
  querySelectorAll: () => [],
}
globalThis.NodeFilter = { SHOW_TEXT: 4 }

// #endregion

// #region minimal React runtime ------------------------------------------------

const states = new Map()
const refs = new Map()
const memos = new Map()
const effectDeps = new Map()
const cleanups = new Map()
let hooks = []
let hookIndex = 0
let dirty = false
let instance = 'default'

const shallowEqual = (a, b) =>
  Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))

const React = {
  createElement(type, props, ...children) {
    const merged = { ...(props || {}) }
    if (children.length > 0) merged.children = children
    return { type, props: merged, key: merged.key === undefined ? null : merged.key }
  },
  useState(initial) {
    const key = instance + '#' + hookIndex++
    if (!states.has(key)) states.set(key, typeof initial === 'function' ? initial() : initial)
    return [
      states.get(key),
      (value) => {
        const next = typeof value === 'function' ? value(states.get(key)) : value
        if (!Object.is(next, states.get(key))) {
          states.set(key, next)
          dirty = true
        }
      },
    ]
  },
  useRef(value) {
    const key = instance + '#' + hookIndex++
    if (!refs.has(key)) refs.set(key, { current: value })
    return refs.get(key)
  },
  useMemo(factory, deps) {
    const key = instance + '#' + hookIndex++
    const previous = memos.get(key)
    if (previous === undefined || !shallowEqual(previous.deps, deps)) {
      const value = factory()
      memos.set(key, { deps, value })
      return value
    }
    return previous.value
  },
  useCallback(fn, deps) {
    return React.useMemo(() => fn, deps)
  },
  useEffect(fn, deps) {
    hooks.push({ key: instance + '#' + hookIndex++, fn, deps })
  },
}

function renderComponent(name, Component, props) {
  instance = name
  hooks = []
  hookIndex = 0
  const tree = Component(props)
  for (const hook of hooks) {
    const previous = effectDeps.get(hook.key)
    if (previous !== undefined && shallowEqual(previous, hook.deps)) continue
    const cleanup = cleanups.get(hook.key)
    if (typeof cleanup === 'function') cleanup()
    const result = hook.fn()
    cleanups.set(hook.key, typeof result === 'function' ? result : undefined)
    effectDeps.set(hook.key, hook.deps)
  }
  return tree
}

/** Render, flush timers, and re-render until no state changed. */
async function settle(name, Component, props) {
  let tree = null
  for (let round = 0; round < 12; round += 1) {
    tree = renderComponent(name, Component, props)
    const changed = dirty
    dirty = false
    await new Promise((resolve) => setTimeout(resolve, 200))
    if (!changed) {
      tree = renderComponent(name, Component, props)
      break
    }
  }
  dirty = false
  return tree
}

// #endregion

// #region fixtures -------------------------------------------------------------

const NOW = Date.now()
const DAY = 24 * 60 * 60 * 1000

const userNode = (key, turn, text, files, at) => ({
  key,
  kind: 'user',
  anchorSeq: 1,
  location: { kind: 'turn', turn: { turn, status: 'closed', start: { time: typeof at === 'number' ? at : NOW } } },
  data: {
    content: [
      { type: 'text', text },
      ...(files || []).map((name) => ({ type: 'file', attachment: { kind: 'file', name } })),
    ],
  },
})

const assistantNode = (key, turn, blocks, at) => ({
  key,
  kind: 'assistant-step',
  anchorSeq: 2,
  location: { kind: 'step', turn: { turn, status: 'closed', start: { time: typeof at === 'number' ? at : NOW } }, step: 1 },
  data: { step: 1, blocks },
})

const nodes = new Map()
const order = []
function add(node) {
  order.push(node.key)
  nodes.set(node.key, node)
}

add(userNode('n1', 1, '帮我把右侧边栏的宽度调整一下，并让文件树默认展开。', ['notes.md']))
add(
  assistantNode('n2', 1, [
    { kind: 'reasoning', text: '先看宽度变量，再看文件树的展开状态。' },
    { kind: 'text', text: '我已经调整了侧边栏宽度。\n\n具体做法是修改 sb-width 变量，并缓存用户偏好。\n\n另外文件树会默认展开。' },
    { kind: 'tool-call', name: 'write', callId: 'c1', argsRaw: '{"file_path":"src/sb.css"}' },
  ]),
)
/* A second reply message inside Turn 1: paragraph numbers must continue, not restart. */
add(assistantNode('n2b', 1, [{ kind: 'text', text: '补记一句话：那次改动之后没有回退。' }]))
add(userNode('n3', 2, '再来一次侧边栏宽度的调整，这次要记住上次的值。'))
add(
  assistantNode('n4', 2, [
    { kind: 'text', text: '侧边栏宽度现在会持久化了。' },
    { kind: 'text', text: '这一段落与搜索词无关。' },
  ]),
)
/* An old Turn: the default window must leave it out. */
const OLD = NOW - 40 * DAY
add(userNode('n5', 3, '这是远古标记的那一轮提问。', undefined, OLD))
add(assistantNode('n6', 3, [{ kind: 'text', text: '远古标记的回复内容在这里。' }], OLD))

const chatSnapshot = { order, nodes }
const sessionSnapshot = { running: false, hasMore: false, loadingOlder: false }
/* Same Session, but with older history still unloaded: typing must not page it in. */
const sessionSnapshotOlder = { running: false, hasMore: true, loadingOlder: false }
const useChat = (selector) => selector(chatSnapshot)
const useSession = (selector) => selector(sessionSnapshot)
const useSessionOlder = (selector) => selector(sessionSnapshotOlder)

// #endregion

// #region fake Cordis context --------------------------------------------------

const zh = {
  'action.open': '搜索当前会话',
  'tab.title': '会话搜索',
  'tab.guideDesc': '搜索当前会话的问题、段落与文件名',
  'search.placeholder': '支持模糊搜索，多个关键词用空格分隔',
  'search.emptyTitle': '没有匹配的内容',
  'search.emptyBody': '换个关键词，或放宽日期/轮次筛选。',
  'search.scope': '搜索范围',
  'hint.title': '搜索当前会话',
  'hint.body': '支持搜索问题、段落与文件名；点击结果即可跳转。',
  'group.turn': '第 {turn} 轮',
  'group.noQuestion': '（无提问文本）',
  'role.user': '提问',
  'role.assistant': '回复',
  'para.index': '第 {index} 段',
  'summary': '{turns} 轮 · {matches} 处命中',
  'truncated': '仅显示前 {count} 条',
  'history.missing': '更早的历史尚未加载',
  'history.target': '正在加载到该段落 · 第 {pages} 页',
  'shortcut.conflict': '「全局搜索」的默认快捷键 {keys} 已被其它命令占用（{ids}）；可在 设置 → 通用设置 → 快捷键 里为它重新绑定',
  'shortcut.fallback': '「全局搜索」的默认快捷键被占用，已临时改用 {keys}；可在 设置 → 通用设置 → 快捷键 里改键',
  'history.load': '加载全部',
  'history.loading': '加载中…',
  'history.failed': '无法加载',
  'jump.missing': '尚未加载',
  'clear': '清空',
  'global.title': '全局搜索',
  'global.subtitle': '支持搜索全部会话的标题、问题、段落与文件名；结果按“会话 → 问题 → 段落”展开，点击即可打开会话并定位到对应位置。',
  'global.building': '正在建立索引…',
  'global.ready': '索引已就绪 · 共 {count} 个会话',
  'global.scope.all': '会话 + 问题 + 段落',
  'global.scope.sessionQuestion': '会话 + 问题',
  'global.scope.session': '仅会话',
  'global.scope.question': '仅问题',
  'global.scope.paragraph': '仅段落',
  'global.scopeHint.all': '任一命中',
  'global.scopeHint.session': '只匹配会话标题',
  'global.search': '搜索',
  'global.idle': '输入关键词开始全局搜索',
  'global.loading': '搜索中…',
  'global.slow.title': '搜索仍在等待 DSH 响应',
  'global.slow.stale': '下方仍是上一次搜索的结果，不是本次搜索的结果。',
  'global.slow.waiting': '搜索请求已发出，正在等待 DSH 返回。',
  'global.slow.note': '如果刚从大会话返回，DSH 可能正在处理会话数据；结果返回后会自动更新，无需重复搜索。',
  'global.error': '搜索失败',
  'global.retry': '重试',
  'global.stats': '{sessions} 个会话 · {questions} 个问题 · {paragraphs} 个段落 · {ms}ms',
  'global.indexed': '已索引 {count} 个会话',
  'global.truncated': '仅显示前 {count} 个会话',
  'global.untitled': '（无标题会话）',
  'global.session.matched': '标题命中',
  'global.session.counts': '{questions} 问 · {paragraphs} 段',
  'global.session.open': '打开会话',
  'filters.label': '筛选',
  'filters.since': '开始',
  'filters.until': '结束',
  'filters.turns': '最近轮次',
  'filters.unlimited': '不限',
  'filters.reset': '重置',
  'filters.modified': '已自定义',
  'filters.lastDays': '最近 {days} 天',
  'filters.allTime': '不限',
  'filters.custom': '自定义',
  'filters.today': '至今',
  'filters.expired': '截止 {date}（{days} 天前），今天的内容不会被搜到',
  'filters.fixToday': '改为今天',
  'filters.summary.allTime': '不限时间',
  'filters.summary.range': '{since} ~ {until}',
  'filters.summary.turns': '最近 {count} 轮',
  'filters.summary.all': '全部范围',
  'panel.scope.all': '全部',
  'panel.scope.question': '仅问题',
  'panel.scope.paragraph': '仅段落',
  'jump.title': '正在跳到第 {turn} 轮…',
  'jump.hint': '正在定位并高亮命中内容',
  'jump.label': '跳转',
  'jump.paraHint': '跳到这一段并高亮命中内容',
  'global.refreshing': '正在重建索引…',
  'expand': '展开',
  'collapse': '收起',
  'global.question.label': '第 {number} 轮',
  'global.question.matched': '问题命中',
  'global.question.empty': '（无提问文本）',
  'global.paragraph.label': '第 {index} 段',
  'global.paragraph.hits': '{count} 处',
  'global.paragraph.more': '还有 {count} 段未显示',
  'global.file.input': '输入',
  'global.file.output': '输出',
  'global.jumpFailed': '尚未加载',
  'global.resultCount': '{count} 处命中',
  'global.question.jump': '跳到该问题',
  'global.archived.badge': '已归档',
  'global.archived.hint': '已归档会话不能打开；结果仅供查看',
  'global.archived.notice': '已归档会话无法打开，结果仅供查看。如需跳转，请先在 DSH 中取消归档。',
  'global.archived.included': '含 {count} 个已归档会话',
  'global.settingsLink': '设置',
  'global.settingsHint': '点击打开设置',
  'global.settingsHintClose': '关闭提示',
  'open': '打开',
  'expandAll': '全部展开',
  'collapseAll': '全部收起',
  'panel.enter': '回车跳到第一条',
  'opening.title': '正在打开会话…',
  'opening.locate': '正在定位到第 {index} 段…',
  'opening.locateTurn': '正在定位到第 {turn} 轮…',
  'opening.locateTarget': '正在定位到目标位置…',
  'opening.locateFile': '正在定位文件…',
  'opening.context': '{title} · 第 {turn} 轮',
  'opening.waitHint': '完成后会自动继续，不需要重复点击',
  'opening.tip': '历史较长时需要一点时间',
  'file.only': '文件',
  'global.refresh': '刷新索引',
  'global.widen': '在全部范围中搜索',
  'global.recent': '最近搜索',
  'global.clearRecent': '清除历史',
  'global.noRecent': '暂无搜索记录',
  'global.timeout': '搜索超时，请重试',
  'global.jumping': '正在打开会话并定位…',
  'global.coverage.excluded': '已排除 {count} 个子代理会话',
  'global.coverage.excludedArchived': '已排除 {count} 个已归档会话',
  'global.coverage.incompleteSessions': '会话数达到上限：已索引 {indexed} / {eligible} 个会话，较早的会话未参与搜索',
  'global.coverage.incompleteChars': '字符数达到上限：已索引 {indexed} / {eligible} 个会话，约覆盖 {used} / {budget} 字符',
  'global.coverage.incompleteOther': '语料未完全覆盖：已索引 {indexed} / {eligible} 个会话',
  'config.includeSubagents': '包含子代理会话',
  'config.includeSubagentsHint': '默认关闭；开启后子代理会话会进入全局索引与结果',
  'config.includeArchived': '包含已归档会话',
  'config.includeArchivedHint': '默认开启；开启后已归档会话仍可被搜索，但结果只能查看、不能打开或跳转；关闭后不进入全局索引与结果',
  'config.starPrompt': '如果这个插件帮到你了，顺手点一颗 ⭐ Star 吧！',
  'config.starCta': '行，给你一颗 Star',
  'global.firstIndex': '首次搜索需要建立索引',
}
const t = (key, params) => {
  const text = zh[key] === undefined ? key : zh[key]
  return text.replace(/\{(\w+)\}/g, (_, name) => String(params && params[name] !== undefined ? params[name] : ''))
}

const registrations = []
let tabDefinition = null
const openedSessions = []
const openedTabs = []
const navigatedBundles = []
const selectedPanels = []
const shortcutDefinitions = []
const services = {
  sidebarRightTabs: {
    register: (definition) => {
      tabDefinition = definition
      return () => {}
    },
    get: (kind) => (tabDefinition !== null && tabDefinition.kind === kind ? tabDefinition : undefined),
  },
  sidebarRight: {
    openTabIn(kind) {
      openedTabs.push(kind)
    },
    openTab(kind) {
      openedTabs.push(kind)
    },
  },
  sessions: { binding: () => ({ session: { loadOlder() {} } }) },
  uiWorkspace: {
    openSession(id) {
      openedSessions.push(id)
    },
  },
  pluginNavigation: {
    openBundle(name) {
      navigatedBundles.push(name)
    },
  },
  layout: {
    selectPanel(id) {
      selectedPanels.push(id)
    },
  },
  shortcuts: {
    /* Simulates another command already owning Ctrl+Alt+Q. The plugin must not silently move away:
       it registers the command unbound and reports the key as taken. */
    platform: 'windows',
    register(definition) {
      const binding = definition.defaults === undefined ? null : definition.defaults['desktop:windows']
      if (binding !== null && binding !== undefined && (binding.code === 'KeyQ' || binding.code === 'KeyF')) {
        throw new Error('overlapping default binding')
      }
      shortcutDefinitions.push(definition)
      return () => {}
    },
    describeBinding(binding) {
      if (binding !== null && binding !== undefined && binding.code === 'KeyQ') {
        return { keys: 'Ctrl+Alt+Q', conflicts: ['another-plugin.split-session'], issue: undefined }
      }
      if (binding !== null && binding !== undefined && binding.code === 'KeyF') {
        /* DSH 0.3.0's file preview registers Ctrl+F as a fixed action while enabled. */
        return { keys: 'Ctrl+F', conflicts: ['documentPreview.source.find'], issue: undefined }
      }
      return { keys: 'Ctrl+Alt+K', conflicts: [], issue: undefined }
    },
  },
}

const ctx = {
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  inject(deps, callback) {
    callback({ get: (name) => services[name] })
    return { dispose() {} }
  },
  get: (name) => services[name],
  slots: {
    inject(name, callback) {
      const dispose = callback()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    register(options, Component) {
      registrations.push({ name: options.name, options, Component })
      return () => {}
    },
  },
  locale: { register: () => () => {}, bind: () => t },
}

// #endregion

// #region canned Host response ------------------------------------------------

const opened = []
let lastSearchBody = null
let lastAction = ''
let lastOptionsBody = null
let searchCoverageOverride = null
let searchDelayMs = 0
let holdNextSearch = false
let releaseHeldSearch = null
let clearRecentCalls = 0
let clearRecentDelayMs = 0
const defaultCoverage = {
  indexedSessions: 3,
  eligibleSessions: 3,
  excludedSubagents: 2,
  excludedArchived: 0,
  sessionLimit: 400,
  charsUsed: 1000,
  charBudget: 8000000,
  sessionLimitHit: false,
  charLimitHit: false,
  incomplete: false,
}
globalThis.fetch = async (url, init) => {
  const body = init === undefined || init.body === undefined ? {} : JSON.parse(init.body)
  lastAction = body.action || ''
  if (body.action === 'search') lastSearchBody = body
  if (body.action === 'search' && searchDelayMs > 0) {
    const wait = searchDelayMs
    searchDelayMs = 0
    await new Promise((resolve) => setTimeout(resolve, wait))
  }
  if (body.action === 'search' && holdNextSearch) {
    holdNextSearch = false
    await new Promise((resolve) => {
      releaseHeldSearch = resolve
    })
  }
  if (body.action === 'save-options') lastOptionsBody = body
  if (body.action === 'clear-recent') {
    clearRecentCalls += 1
    if (clearRecentDelayMs > 0) {
      const wait = clearRecentDelayMs
      clearRecentDelayMs = 0
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, value: { recent: [] } }) }
  }
  /* The progress probe must terminate: an already-built index stops the page's polling. */
  if (body.action === 'status') {
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        value: { sessions: 3, builtAt: 1000, buildMs: 12, progress: { active: false, done: 3, total: 3 } },
      }),
    }
  }
  const query = typeof body.query === 'string' ? body.query : ''
  const value = {
    query,
    scope: body.scope || 'all',
    sessions: [
      {
        id: 's1',
        title: '侧边栏宽度调整',
        cwd: 'C:/work/demo',
        createdAt: 1000,
        archived: query.includes('归档'),
        matched: true,
        questionTotal: 2,
        paragraphTotal: 2,
        questions: [
          {
            seq: 1,
            number: 1,
            anchor: '帮我把右侧边栏的宽度调整一下',
            text: '帮我把右侧边栏的宽度调整一下',
            matched: true,
            inputFiles: ['notes.md'],
            paragraphTotal: 2,
            paragraphs: [
              {
                seq: 2,
                index: 1,
                turn: 1,
                kind: 'text',
                anchor: '我已经调整了侧边栏宽度。',
                text: '我已经调整了侧边栏宽度。',
                hits: 2,
                matched: true,
                textMatched: true,
                outputFiles: [],
                matchedFiles: [],
              },
              {
                seq: 2,
                index: 2,
                turn: 1,
                kind: 'file',
                anchor: 'sb.css',
                text: '',
                hits: 1,
                matched: true,
                textMatched: false,
                outputFiles: ['sb.css'],
                matchedFiles: ['sb.css'],
              },
            ],
          },
        ],
      },
    ],
    stats: {
      sessions: 1,
      questions: 1,
      paragraphs: 1,
      archivedSessions: query.includes('归档') ? 1 : 0,
      indexed: 3,
      truncated: false,
      tookMs: 7,
      coverage: searchCoverageOverride === null ? defaultCoverage : searchCoverageOverride,
    },
    recent: body.action === 'recent' ? ['侧边栏'] : query === '' ? [] : [query],
  }
  return { ok: true, status: 200, json: async () => ({ ok: true, value }) }
}

// #endregion

// #region helpers --------------------------------------------------------------

const failures = []
const check = (label, condition, detail) => {
  if (!condition) failures.push(label + (detail === undefined ? '' : ' — ' + detail))
}

/** Depth-first search for an element with one class name, arrays included. */
function findNode(node, className) {
  if (node === null || node === undefined || node === false) return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findNode(child, className)
      if (found !== null) return found
    }
    return null
  }
  if (typeof node !== 'object') return null
  if (node.props && node.props.className === className) return node
  if (node.props && node.props.children !== undefined) return findNode(node.props.children, className)
  return null
}

/** Every node with exactly this className, in tree order. */
function findAll(node, className, out = []) {
  if (node === null || node === undefined || node === false) return out
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, className, out)
    return out
  }
  if (typeof node !== 'object') return out
  if (node.props && node.props.className === className) out.push(node)
  if (node.props && node.props.children !== undefined) findAll(node.props.children, className, out)
  return out
}

/** Every node whose className list contains this class (stateful variants add a second class). */
function findAllInClass(node, className, out = []) {
  if (node === null || node === undefined || node === false) return out
  if (Array.isArray(node)) {
    for (const child of node) findAllInClass(child, className, out)
    return out
  }
  if (typeof node !== 'object') return out
  if (node.props && typeof node.props.className === 'string' && node.props.className.split(/\s+/).includes(className)) {
    out.push(node)
  }
  if (node.props && node.props.children !== undefined) findAllInClass(node.props.children, className, out)
  return out
}

const findClass = (node, className) => findAllInClass(node, className)[0] ?? null

const flatten = (node, out = []) => {
  if (node === null || node === undefined || node === false) return out
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node))
    return out
  }
  if (Array.isArray(node)) {
    for (const child of node) flatten(child, out)
    return out
  }
  if (node.props && node.props.children !== undefined) flatten(node.props.children, out)
  return out
}

// #endregion

// #region run ------------------------------------------------------------------

if (moduleDef === null) {
  console.error('FAIL: the module did not call window.__ModuleLoader__.load')
  process.exit(1)
}
if (moduleDef.id !== 'dsh-chat-search') {
  console.error('FAIL: module id mismatch:', moduleDef.id)
  process.exit(1)
}

const plugin = moduleDef.factory((name) => {
  if (name === 'react') return React
  throw new Error('unexpected require: ' + name)
})

/* The UI badge and the manifest must never drift apart. */
const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8'))
if (plugin.build !== 'v' + manifest.version) {
  console.error('FAIL: build badge', plugin.build, '!= manifest version', manifest.version)
  process.exit(1)
}
if (
  manifest.engines?.dsh !== '>=0.2.0-rc.1 <0.5.0-0' ||
  manifest.dsh?.compatibility?.dsh !== manifest.engines?.dsh
) {
  console.error('FAIL: DSH compatibility ranges drifted or lost 0.4.x support')
  process.exit(1)
}

/* The CSS selector and the registry key must agree, or the native highlight silently paints nothing. */
const highlightRule = code.match(/::highlight\(([^)]+)\)/)
if (highlightRule === null || highlightRule[1] !== plugin.highlight) {
  console.error('FAIL: ::highlight() selector', highlightRule && highlightRule[1], '!= highlight name', plugin.highlight)
  process.exit(1)
}

/* Keyword marks and the arrival marker share one amber, distinct from every row background. */
if (!/::highlight\(dsh-chat-search\)\{[^}]*rgba\(255,\s*199,\s*0/.test(code)) {
  console.error('FAIL: the native highlight is not amber')
  process.exit(1)
}
if (!/\.dsh-cg-page mark\{[^}]*rgba\(255,\s*199,\s*0/.test(code)) {
  console.error('FAIL: page keyword marks are not amber')
  process.exit(1)
}
/* The landing marker is the left rail now; the old tinted block is gone on purpose. */
if (!/\.dsh-csearch-rail\{[^}]*rgba\(74,\s*144,\s*255/.test(code)) {
  console.error('FAIL: the landing rail is not blue')
  process.exit(1)
}
if (/data-dsh-csearch-selected/.test(code)) {
  console.error('FAIL: the removed paragraph-tint path is still in the source')
  process.exit(1)
}
/* The blue rail follows the selected hit's rendered block, while the landing keeps its anchor
   block for scrolling. If a flattened table anchor cannot be matched, the selected hit's rail
   becomes the fallback for centring and late re-centring, so the jump cannot revert to the
   message's first keyword. Guard both halves against future cleanups. */
if (
  !/function blockElementOfRange\(range, row\)/.test(code) ||
  !/function railRangeFor\(row, anchorRange, hitRange\)/.test(code) ||
  !/anchorBlock\.nextElementSibling === hitBlock/.test(code) ||
  !/if \(railRange !== null\)/.test(code) ||
  !/paintSelection\(row, anchor, words, focus, selected\)/.test(code)
) {
  console.error('FAIL: the blue rail no longer follows the selected hit block / adjacent list paragraph')
  process.exit(1)
}
if (
  !/selectedRange = anchorRange/.test(code) ||
  !/if \(selectedRow === row && rangeAlive\(selectedRange\)\) return selectedRange/.test(code)
) {
  console.error('FAIL: the jump landing range no longer stays anchored to paragraphBlockRange')
  process.exit(1)
}
if (
  !/function selectedRailRangeOf\(row\)/.test(code) ||
  !/const fallback = paragraph === null \? selectedRailRangeOf\(row\) : null/.test(code) ||
  !/const fallback = selectedRailRangeOf\(row\)/.test(code) ||
  !/if \(fallback !== null\) return fallback/.test(code)
) {
  console.error('FAIL: a missing paragraph anchor no longer falls back to the selected hit rail')
  process.exit(1)
}
/* Blue maps a panel result to the paragraph it lands on. The global page is not that pair:
   neither its opened row nor its snippet occurrence may reuse the picked blue. */
if (code.includes('.dsh-cg-para--picked')) {
  console.error('FAIL: the global page still has a blue picked row')
  process.exit(1)
}
if (!/\.dsh-csearch-item--picked\{[^}]*rgba\(74,\s*144,\s*255/.test(code)) {
  console.error('FAIL: the panel does not mark the picked row')
  process.exit(1)
}
if (code.includes('.dsh-cg-snippet mark.dsh-csearch-hitmark--picked') || /\.dsh-cg-para:hover\{[^}]*rgba\(74,\s*144,\s*255/.test(code)) {
  console.error('FAIL: the global page still paints keyword feedback blue')
  process.exit(1)
}
if (!/\.dsh-cg-snippet mark\.dsh-csearch-hitmark:hover\{[^}]*rgba\(255,\s*199,\s*0/.test(code)) {
  console.error('FAIL: global snippet hover lost its amber keyword feedback')
  process.exit(1)
}
if (!/\.dsh-csearch-root>\.dsh-jump-mask\{[^}]*inset:0[^}]*border-radius:14px 14px 0 0/.test(code)) {
  console.error('FAIL: the panel mask no longer reaches the panel edges')
  process.exit(1)
}
if (!/\[data-dockkit-pane\]:has\(\.dsh-csearch-root>\.dsh-jump-mask\)::after/.test(code)) {
  console.error('FAIL: the panel mask no longer covers its host pane, including the tab title')
  process.exit(1)
}
if (!/\[data-dockkit-pane\]:has\(\.dsh-csearch-root>\.dsh-jump-mask\) \.dsh-csearch-root>\.dsh-jump-mask[^}]*background:transparent/.test(code)) {
  console.error('FAIL: the panel mask paints a second scrim over its pane scrim')
  process.exit(1)
}
if (!/\.dsh-cg-page>\.dsh-jump-mask\{[^}]*top:0;bottom:0[^}]*max-width:1080px[^}]*translateX\(-50%\)/.test(code)) {
  console.error('FAIL: the global mask does not fill its centred content column to the page edges')
  process.exit(1)
}
if (!/\.dsh-jump-mask\{[^}]*color-mix\([^}]*--dsw-alias-bg-mask-2[^}]*55%/.test(code)) {
  console.error('FAIL: the mask does not thin the DSH subtle neutral mask colour')
  process.exit(1)
}
if (code.includes('.dsh-csearch-results[data-loading="true"]')) {
  console.error('FAIL: the panel results still dim underneath the jump mask')
  process.exit(1)
}
/* The two search surfaces must share the prompt/empty/scope wording, not just look similar. */
const zhBlock = code.slice(code.indexOf('const zh = {'), code.indexOf('const en = {'))
const enBlock = code.slice(code.indexOf('const en = {'), code.indexOf('const CSS = ['))
for (const key of ['search.placeholder', 'search.emptyTitle', 'search.emptyBody', 'search.scope']) {
  const count = (zhBlock.match(new RegExp("'" + key.replace('.', '\\.') + "':", 'g')) || []).length +
    (enBlock.match(new RegExp("'" + key.replace('.', '\\.') + "':", 'g')) || []).length
  if (count !== 2) {
    console.error('FAIL: shared search copy is not defined once per language:', key, count)
    process.exit(1)
  }
}
if (zhBlock.includes('检索')) {
  console.error('FAIL: the Chinese UI still mixes 检索 with the 搜索 wording')
  process.exit(1)
}
if (
  !zhBlock.includes("'hint.body': '支持搜索问题、段落与文件名；点击结果即可跳转。'") ||
  !zhBlock.includes("'tab.guideDesc': '搜索当前会话的问题、段落与文件名'")
) {
  console.error('FAIL: session-search descriptions do not use the question/paragraph search targets')
  process.exit(1)
}
/* The two settings controls need a stronger border than the host's faint dividers. */
if (
  !/\.dsh-cfg-select-trigger\{[^}]*border:1px solid/.test(code) ||
  !/\.dsh-cfg-input\{[^}]*border:1px solid/.test(code)
) {
  console.error('FAIL: settings controls still use a faint border')
  process.exit(1)
}
/* Focus must replace the border with DSH's blue; an offset outline would leave the old border visible. */
const configFocusRule = /\.dsh-cfg-input:focus,\.dsh-cfg-select-trigger:focus-visible\{([^}]*)\}/.exec(code)
if (
  configFocusRule === null ||
  configFocusRule[1] !== 'border-color:var(--dsw-alias-state-business-primary,#4f6ef7);outline:none'
) {
  console.error('FAIL: settings controls do not replace their border with the DSH blue focus colour')
  process.exit(1)
}
/* brand-primary flips between near-black and near-white with the theme: it is a foreground,
   never a fill or accent. Theme-dependent fills and focus rings must use their own tokens. */
if (/var\(--dsw-alias-brand-primary\)/.test(code)) {
  console.error('FAIL: a theme-inverting brand-primary token is still used as a fill or accent')
  process.exit(1)
}
if (code.includes('--dsw-alias-bg-layer-4')) {
  console.error('FAIL: the settings switch still prefixes a surface token the theme does not define')
  process.exit(1)
}
if (!/outline:var\(--dsw-focus-ring-width,2px\) solid var\(--dsw-focus-ring-color,var\(--dsw-alias-brand-primary-new-colorprimary-new-color\)\)/.test(code)) {
  console.error('FAIL: focus outlines do not read the DSH focus ring colour')
  process.exit(1)
}
const cfgSaveRule = /\.dsh-cfg-save\{([^}]*)\}/.exec(code)
if (
  cfgSaveRule === null ||
  !cfgSaveRule[1].includes('background:var(--dsw-alias-button-info-fill)') ||
  !cfgSaveRule[1].includes('color:var(--dsw-alias-label-on-color)') ||
  !/\.dsh-cfg-save:hover:not\(:disabled\)\{background:var\(--dsw-alias-button-info-hover\)\}/.test(code)
) {
  console.error('FAIL: the settings save button does not pair an info fill with its on-color foreground')
  process.exit(1)
}
const cfgSwitchRule = /\.dsh-cfg-switch\{([^}]*)\}/.exec(code)
const cfgKnobRule = /\.dsh-cfg-switch-knob\{([^}]*)\}/.exec(code)
const cfgKnobOnRule = /\.dsh-cfg-switch--on \.dsh-cfg-switch-knob\{([^}]*)\}/.exec(code)
if (
  cfgSwitchRule === null ||
  !cfgSwitchRule[1].includes('background:var(--dsw-alias-border-l3)') ||
  !/\.dsh-cfg-switch--on\{background:var\(--dsw-alias-brand-primary-new-colorprimary-new-color\)\}/.test(code) ||
  cfgKnobRule === null ||
  !cfgKnobRule[1].includes('background:var(--dsw-alias-switch-thumb)') ||
  cfgKnobOnRule === null ||
  !cfgKnobOnRule[1].includes('background:var(--dsw-alias-label-on-color)')
) {
  console.error('FAIL: the settings switch does not use theme-aware track and thumb colours')
  process.exit(1)
}
if (/color:#fff(?![0-9a-f])/i.test(code) || /background:#fff(?![0-9a-f])/i.test(code)) {
  console.error('FAIL: a settings control still paints a fixed white foreground or fill')
  process.exit(1)
}

plugin.apply(ctx)

const byName = (name) => registrations.filter((entry) => entry.name === name)

check('header button registered', byName('conversation.session.header.utilities').length >= 2)
check(
  'jump runner registered',
  byName('conversation.session.header.utilities').some((entry) => entry.options.id === 'dsh-chat-search/tab:jump'),
)
check('left rail icon registered', byName('sidebar.panellist').some((entry) => entry.options.id === 'global-search'))
check('global page registered', byName('main').some((entry) => entry.options.key === 'global-search'))
check('tab type registered', tabDefinition !== null)
/* The start-page guide lists registered types that contribute a capsule; picking it opens the tab. */
const guide = tabDefinition === null ? undefined : tabDefinition.guide
check(
  'tab type contributes a guide capsule',
  Array.isArray(guide) && guide.length === 1 && guide[0].id === tabDefinition.id && guide[0].order > 0,
  JSON.stringify(guide),
)
check(
  'guide capsule has localized copy',
  Array.isArray(guide) && guide.length === 1 && typeof guide[0].title() === 'string' && typeof guide[0].description() === 'string',
  Array.isArray(guide) && guide.length === 1 ? JSON.stringify([guide[0].title(), guide[0].description()]) : 'no guide',
)
check(
  'guide capsule carries the search glyph',
  Array.isArray(guide) && guide.length === 1 && typeof guide[0].icon === 'function',
  Array.isArray(guide) && guide.length === 1 ? typeof guide[0].icon : 'no guide',
)
/* 1.4.3 brand rollout: an accepted "镜泡同构" SVG for the plugin icon, one monochrome brand
   mark on the left rail + guide capsule, and a single pure magnifier for every action glyph. */
const iconFile = fs.readFileSync(path.join(here, '..', 'icon.svg'), 'utf8')
check(
  'plugin icon is the accepted A brand SVG without raster or watermark',
  iconFile.includes('viewBox="0 0 24 24"') &&
    iconFile.includes('fill="#2F6FED"') &&
    iconFile.includes('fill="#84B4FC"') &&
    !iconFile.includes('<image') &&
    !iconFile.includes('豆包') &&
    !iconFile.includes('AI生成'),
)
const guideIconEl = Array.isArray(guide) && guide.length === 1 ? guide[0].icon({ size: 16 }) : null
check(
  'guide capsule renders the monochrome brand mark',
  guideIconEl !== null && typeof guideIconEl.type === 'function' && guideIconEl.type.name === 'IconBrandMark',
  guideIconEl === null ? 'no guide icon' : String(guideIconEl.type && guideIconEl.type.name),
)
const guideBrandSvg = guideIconEl === null ? null : guideIconEl.type(guideIconEl.props)
check(
  'brand mark is a 24-grid currentColor SVG with the bubble lens and inner line',
  guideBrandSvg !== null &&
    guideBrandSvg.type === 'svg' &&
    guideBrandSvg.props.viewBox === '0 0 24 24' &&
    JSON.stringify(guideBrandSvg.props).includes('currentColor') &&
    code.includes('function IconBrandMark') &&
    code.includes('const BRAND_MARK_PATH'),
)
const leftRailEntry = byName('sidebar.panellist').find((entry) => entry.options.id === 'global-search')
const leftRailIconEl = leftRailEntry === undefined ? null : leftRailEntry.Component({ size: 18 })
check(
  'left rail entry uses the same brand mark',
  leftRailIconEl !== null && typeof leftRailIconEl.type === 'function' && leftRailIconEl.type.name === 'IconBrandMark',
  leftRailIconEl === null ? 'no left rail icon' : String(leftRailIconEl.type && leftRailIconEl.type.name),
)
const searchGlyphUses = (code.match(/h\(IconSearch\b/g) || []).length
const magnifierPathUses = (code.match(/M10\.4 10\.4 14 14/g) || []).length
check(
  'header button, panel title and both search fields share one pure magnifier',
  searchGlyphUses === 4 &&
    magnifierPathUses === 1 &&
    !code.includes('M12.4 12.4 17 17'),
  `h(IconSearch) x${searchGlyphUses}, magnifier path x${magnifierPathUses}`,
)
check('body registered under the type id', byName('sidebar.right.pane.tab').length === 1)

// #region plugin settings card -------------------------------------------------

const configEntry = byName('plugins.bundle.config').find((entry) => entry.options.key === 'dsh-chat-search')
check('plugin settings card registered', configEntry !== undefined)
if (configEntry !== undefined) {
  const wrapper = configEntry.Component({ view: 'detail' })
  let configTree = await settle('config-card', wrapper.type, wrapper.props)
  const starLink = findClass(configTree, 'dsh-cfg-star')
  check(
    'the settings card links to the repository for a Star',
    starLink !== null &&
      starLink.type === 'a' &&
      starLink.props.href === 'https://github.com/timefarer/dsh-chat-search' &&
      starLink.props.target === '_blank' &&
      typeof starLink.props.rel === 'string' &&
      starLink.props.rel.includes('noopener') &&
      flatten(starLink).join('').includes('Star'),
    starLink === null ? 'no star link' : JSON.stringify(flatten(starLink)),
  )
  const starRule = /\.dsh-cfg-star\{([^}]*)\}/.exec(code)
  check(
    'the Star link is a borderless, visibly tinted row below the settings',
    starRule !== null &&
      starRule[1].includes('width:100%') &&
      starRule[1].includes('margin-top:10px') &&
      starRule[1].includes('background:rgba(65,118,230,.06)') &&
      starRule[1].includes('background:color-mix(in srgb,var(--dsw-alias-brand-primary-new-colorprimary-new-color) 6%,var(--dsw-alias-bg-layer-2))') &&
      starRule[1].includes('border:0') &&
      starRule[1].includes('padding:9px 12px') &&
      starRule[1].includes('font-size:12px') &&
      starRule[1].includes('var(--dsw-alias-label-secondary)') &&
      !/(?:^|;)border:\.5px/.test(starRule[1]),
    starRule === null ? 'no star rule' : starRule[1],
  )
  const starHoverRule = /\.dsh-cfg-star:hover\{([^}]*)\}/.exec(code)
  check(
    'the Star footer does not gain a box on hover',
    starHoverRule !== null &&
      starHoverRule[1].includes('var(--dsw-alias-label-primary)') &&
      !starHoverRule[1].includes('background') &&
      !starHoverRule[1].includes('border'),
    starHoverRule === null ? 'no star hover rule' : starHoverRule[1],
  )
  const starCtaRule = /\.dsh-cfg-star-cta\{([^}]*)\}/.exec(code)
  check(
    'the Star call to action stays blue but muted until hover',
    starCtaRule !== null &&
      starCtaRule[1].includes('margin-left:auto') &&
      starCtaRule[1].includes('color-mix(in srgb,var(--dsw-alias-brand-primary-new-colorprimary-new-color) 72%,var(--dsw-alias-label-secondary))') &&
      starCtaRule[1].includes('font-weight:600') &&
      starCtaRule[1].includes('text-decoration:underline'),
    starCtaRule === null ? 'no star CTA rule' : starCtaRule[1],
  )
  const subagentSwitch = () =>
    findAllInClass(configTree, 'dsh-cfg-switch').find((node) => node.props['aria-label'] === '包含子代理会话')
  const archivedSwitch = () =>
    findAllInClass(configTree, 'dsh-cfg-switch').find((node) => node.props['aria-label'] === '包含已归档会话')
  check('the settings card has the subagent switch', subagentSwitch() !== undefined)
  check('the subagent switch is off by default', subagentSwitch() && subagentSwitch().props['aria-checked'] === false)
  check('the settings card has the archived-session switch', archivedSwitch() !== undefined)
  check(
    'the archived-session switch is on by default',
    archivedSwitch() !== undefined && archivedSwitch().props['aria-checked'] === true,
  )
  if (subagentSwitch()) {
    subagentSwitch().props.onClick()
    configTree = await settle('config-card', wrapper.type, wrapper.props)
    check('the subagent switch turns on', subagentSwitch() && subagentSwitch().props['aria-checked'] === true)
    const saveButton = findNode(configTree, 'dsh-cfg-save')
    if (saveButton !== null) saveButton.props.onClick()
    await settle('config-card', wrapper.type, wrapper.props)
    check(
      'saving the settings card sends includeSubagents',
      lastOptionsBody !== null &&
        lastOptionsBody.options !== undefined &&
        lastOptionsBody.options.includeSubagents === true &&
        lastOptionsBody.options.includeArchived === true,
      JSON.stringify(lastOptionsBody),
    )
  }
}

// #endregion

// #region in-conversation panel -----------------------------------------------

const bodyRegistration = byName('sidebar.right.pane.tab')[0]
const panelProps = {
  t,
  sessionId: 'session-1',
  useChat,
  useSession,
  requestOlder: () => true,
  ...bodyRegistration.options.inject('session-1'),
}

let panelTree = await settle('panel', bodyRegistration.Component, panelProps)
const panelInput = findNode(panelTree, 'dsh-csearch-input')
check('search input rendered', panelInput !== null)
check(
  'the session search input shares the global multi-keyword placeholder',
  panelInput !== null && panelInput.props.placeholder === '支持模糊搜索，多个关键词用空格分隔',
  panelInput === null ? 'no input' : String(panelInput.props.placeholder),
)
const panelHintText = flatten(panelTree).join('|').replace(/\|/g, '')
check(
  'the empty session-search hint is concise and uses the panel wording',
  panelHintText.includes('搜索当前会话') &&
    panelHintText.includes('支持搜索问题、段落与文件名；点击结果即可跳转。') &&
    !panelHintText.includes('多个关键词用空格分隔'),
  panelHintText.slice(0, 220),
)
if (panelInput !== null) panelInput.props.onChange({ target: { value: '侧边栏 宽度' } })
panelTree = await settle('panel', bodyRegistration.Component, panelProps)
const panelText = flatten(panelTree).join('|')
const panelPlain = panelText.replace(/\|/g, '')
const panelResults = findNode(panelTree, 'dsh-csearch-results')
check('turn 1 group', panelText.includes('第 1 轮'), panelText.slice(0, 200))
check('turn 2 group', panelText.includes('第 2 轮'), panelText.slice(0, 300))
check('summary reports 2 turns and 4 hits', panelText.includes('2 轮 · 4 处命中'), panelText.slice(0, 300))
check(
  'session results no longer carry a second loading opacity while the reply is running',
  panelResults !== null && panelResults.props['data-loading'] === undefined,
  panelResults === null ? 'no results' : JSON.stringify(panelResults.props),
)
check('group header carries the question', panelPlain.includes('帮我把右侧边栏的宽度调整一下'), panelText.slice(0, 300))
check('reports paragraph position', panelText.includes('第 1 段'))
check('assistant role label', panelText.includes('回复'))
check('user role label', panelText.includes('提问'))
check('unrelated paragraph excluded', !panelText.includes('这一段落与搜索词无关'))
/* The registry reported another owner for Ctrl+Alt+Q: the panel must say so instead of looking broken. */
check(
  'shortcut conflict names the command and the native keys',
  panelText.includes('「全局搜索」') && panelText.includes('Ctrl+Alt+Q') && panelText.includes('another-plugin.split-session'),
  panelText.slice(0, 300),
)

/* The second reply message of Turn 1: paragraph numbers continue across messages, and the file
   row of the first message must not consume a number (the Host numbers paragraphs the same way). */
let offsetTree = await settle('panel-offset', bodyRegistration.Component, panelProps)
const offsetInput = findNode(offsetTree, 'dsh-csearch-input')
if (offsetInput !== null) offsetInput.props.onChange({ target: { value: '补记一句话' } })
offsetTree = await settle('panel-offset', bodyRegistration.Component, panelProps)
const offsetText = flatten(offsetTree).join('|')
check('a second reply message keeps its Turn', offsetText.includes('第 1 轮'), offsetText.slice(0, 200))
check(
  'paragraph numbers continue across reply messages',
  offsetText.includes('第 4 段'),
  offsetText.slice(0, 300),
)

/* Typing must not page history in: the conversation scrollport has to stay where the reader left it. */
let olderRequests = 0
const panelPropsOlder = {
  ...panelProps,
  useSession: useSessionOlder,
  requestOlder: () => {
    olderRequests += 1
    return true
  },
}
let olderTree = await settle('panel-older', bodyRegistration.Component, panelPropsOlder)
const olderInput = findNode(olderTree, 'dsh-csearch-input')
if (olderInput !== null) olderInput.props.onChange({ target: { value: '侧边栏 宽度' } })
olderTree = await settle('panel-older', bodyRegistration.Component, panelPropsOlder)
const olderText = flatten(olderTree).join('|')
check('typing does not page older history', olderRequests === 0, `requestOlder calls: ${olderRequests}`)
/* Older Turns now come from the Host corpus, so the history banner is intentionally gone. */
check('no load-all banner is offered', !olderText.includes('更早的历史尚未加载'), olderText.slice(0, 300))

// #endregion

// #region global page ----------------------------------------------------------

const page = byName('main').find((entry) => entry.options.key === 'global-search')
const pageProps = {
  ...page.options.inject(),
  t,
  useSessions: (selector) => selector({ byId: { s1: { title: '侧边栏宽度调整', cwd: 'C:/work/demo' } } }),
  openTarget: (sessionId, jump) => opened.push({ sessionId, jump }),
}

let pageTree = await settle('page', page.Component, pageProps)
const pageInput = findNode(pageTree, 'dsh-cg-input')
check('global input rendered', pageInput !== null)
check(
  'the global and session search inputs share the exact same placeholder',
  pageInput !== null &&
    panelInput !== null &&
    pageInput.props.placeholder === panelInput.props.placeholder,
  pageInput === null || panelInput === null
    ? 'missing input'
    : JSON.stringify([panelInput.props.placeholder, pageInput.props.placeholder]),
)
check('all five scopes rendered', flatten(pageTree).join('|').includes('会话 + 问题 + 段落'))
/* The idle page polls a non-blocking status; a built index hides the first-index hint. */
const indexedIdleText = flatten(pageTree).join('|')
check('first-index hint hides once the index exists', !indexedIdleText.includes('首次搜索需要建立索引'), indexedIdleText.slice(0, 220))
check(
  'placeholder explains the multi-keyword search',
  pageInput !== null && typeof pageInput.props.placeholder === 'string' && pageInput.props.placeholder.includes('支持模糊搜索'),
  pageInput === null ? 'no input' : String(pageInput.props.placeholder),
)
check('subtitle names the four match targets', indexedIdleText.includes('标题、问题、段落与文件名'), indexedIdleText.slice(0, 260))
const idleVersionButton = findClass(pageTree, 'dsh-cg-build-link')
check(
  'the version badge beside the title is the Settings button before any search',
  idleVersionButton !== null &&
    idleVersionButton.type === 'button' &&
    flatten(idleVersionButton).join('') === buildVersion &&
    idleVersionButton.props['aria-label'] === '设置' &&
    idleVersionButton.props.title === '设置',
  idleVersionButton === null ? 'no version button' : JSON.stringify(idleVersionButton.props),
)
const idleVersionChildren =
  idleVersionButton === null
    ? []
    : Array.isArray(idleVersionButton.props.children)
      ? idleVersionButton.props.children
      : [idleVersionButton.props.children]
check(
  'the version button carries a small chevron as a clickable cue',
  idleVersionChildren.some((child) => child !== null && child !== undefined && child.props && child.props.className === 'dsh-cg-build-caret'),
  JSON.stringify(idleVersionChildren.map((child) => (child && child.props ? child.props.className : typeof child))),
)
check(
  'the version button brightens its surface on hover',
  /\.dsh-cg-build-link:hover:not\(:disabled\)\{[^}]*background:var\(--dsw-alias-interactive-bg-hover\)/.test(code),
)
const firstVisitHint = findClass(pageTree, 'dsh-cg-build-hint')
check(
  'a first-visit hint explains the version button opens settings',
  firstVisitHint !== null && flatten(firstVisitHint).join('').includes('点击打开设置'),
  firstVisitHint === null ? 'no hint' : flatten(firstVisitHint).join('|'),
)
const buildHintRule = /\.dsh-cg-build-hint\{([^}]*)\}/.exec(code)
check(
  'the hint keeps one horizontal line instead of collapsing into a vertical stack',
  buildHintRule !== null &&
    buildHintRule[1].includes('width:max-content') &&
    buildHintRule[1].includes('white-space:nowrap'),
  buildHintRule === null ? 'no hint rule' : buildHintRule[1],
)
const firstVisitHintWrap = findClass(pageTree, 'dsh-cg-build-wrap')
check(
  'the first-visit hint marks the version button as animated',
  firstVisitHintWrap !== null && firstVisitHintWrap.props['data-hint'] === 'true',
  firstVisitHintWrap === null ? 'no hint wrapper' : String(firstVisitHintWrap.props['data-hint']),
)
const firstVisitHintClose = findClass(pageTree, 'dsh-cg-build-hint-close')
check(
  'the first-visit hint offers a close control',
  firstVisitHintClose !== null &&
    firstVisitHintClose.props['aria-label'] === '关闭提示' &&
    firstVisitHintClose.props.title === '关闭提示',
  firstVisitHintClose === null ? 'no close control' : JSON.stringify(firstVisitHintClose.props),
)
check(
  'the first-visit hint has a pulse and bob animation that respects reduced motion',
  /@keyframes dsh-cg-build-pulse/.test(code) &&
    /@keyframes dsh-cg-hint-bob/.test(code) &&
    /@media \(prefers-reduced-motion: reduce\)\{\.dsh-cg-build-wrap\[data-hint="true"\] \.dsh-cg-build-link,\.dsh-cg-build-hint\{animation:none/.test(code),
)
const buildLinkRule = /\.dsh-cg-build-link\{([^}]*)\}/.exec(code)
check(
  'the version Settings button keeps the subtle version badge look',
  buildLinkRule !== null &&
    buildLinkRule[1].includes('background:transparent') &&
    buildLinkRule[1].includes('font-size:11px') &&
    buildLinkRule[1].includes('cursor:pointer') &&
    /\.dsh-cg-build\{[^}]*border:\.5px solid var\(--dsw-alias-border-l1\)/.test(code),
  buildLinkRule === null ? 'no build link rule' : buildLinkRule[1],
)
check(
  'no extra settings control or icon clutters the page header',
  !code.includes('.dsh-cg-head-settings') && !code.includes('function IconSettings'),
)
/* The Host index is long-lived; remounting the page after a jump must not show the first-build
   workspace again just because this component's state starts empty. */
const remountTree = renderComponent('page-remount', page.Component, pageProps)
check(
  'a remount knows the index is already built',
  !flatten(remountTree).join('|').includes('正在建立索引'),
  flatten(remountTree).join('|').slice(0, 300),
)

if (pageInput !== null) pageInput.props.onChange({ target: { value: '侧边栏' } })
pageTree = await settle('page', page.Component, pageProps)
const pageText = flatten(pageTree).join('|')
const pagePlain = pageText.replace(/\|/g, '')
check(
  'the relative filter summary uses its label, not a raw i18n key',
  pagePlain.includes('最近 14 天 · 至今 · 最近 30 轮') && !pageText.includes('filters.relative'),
  pageText.slice(0, 500),
)
check(
  'the page says how many subagent sessions were excluded',
  pagePlain.includes('已排除 2 个子代理会话') &&
    !pagePlain.includes('可在插件设置中开启') &&
    !pagePlain.includes('（只读）'),
  pageText.slice(0, 600),
)
check('the coverage notice is rendered with its own class', findAllInClass(pageTree, 'dsh-cg-coverage').length === 1)
check(
  'the coverage line no longer carries a settings button',
  findClass(pageTree, 'dsh-cg-coverage-settings') === null,
)
const versionSettingsButton = findClass(pageTree, 'dsh-cg-build-link')
check(
  'the version badge stays the Settings button while results are shown',
  versionSettingsButton !== null &&
    versionSettingsButton.type === 'button' &&
    flatten(versionSettingsButton).join('') === buildVersion &&
    versionSettingsButton.props['aria-label'] === '设置',
  versionSettingsButton === null ? 'no version button' : JSON.stringify(versionSettingsButton.props),
)
if (versionSettingsButton !== null) versionSettingsButton.props.onClick()
check(
  'the version button opens this bundle on the Plugins page',
  navigatedBundles.includes('dsh-chat-search'),
  JSON.stringify(navigatedBundles),
)
pageTree = await settle('page', page.Component, pageProps)
check(
  'opening settings from the version button dismisses the hint',
  findClass(pageTree, 'dsh-cg-build-hint') === null &&
    storageData.get('dsh-chat-search.settingsHintDismissed') === '2',
  findClass(pageTree, 'dsh-cg-build-hint') === null ? 'hint hidden' : 'hint still visible',
)
/* A host without the plugin manager navigation service falls back to selecting the Plugins panel. */
const savedPluginNavigation = services.pluginNavigation
services.pluginNavigation = undefined
const fallbackNavigated = page.options.inject().openSettings()
check(
  'the settings shortcut falls back to the Plugins panel',
  fallbackNavigated === true && selectedPanels.includes('plugins'),
  JSON.stringify(selectedPanels),
)
services.pluginNavigation = savedPluginNavigation
/* A flag written by the previous hint revision no longer suppresses the refreshed guide. */
storageData.set('dsh-chat-search.settingsHintDismissed', '1')
const refreshedHintTree = await settle('page-hint-refresh', page.Component, pageProps)
check(
  'an older dismissal flag no longer hides the refreshed hint',
  findClass(refreshedHintTree, 'dsh-cg-build-hint') !== null,
)
/* A fresh visit after the stored flag is cleared shows the hint once more, and closing it is remembered. */
storageData.delete('dsh-chat-search.settingsHintDismissed')
let hintCloseTree = await settle('page-hint-close', page.Component, pageProps)
const freshHintClose = findClass(hintCloseTree, 'dsh-cg-build-hint-close')
check(
  'a later first visit still shows the hint until it is dismissed',
  findClass(hintCloseTree, 'dsh-cg-build-hint') !== null && freshHintClose !== null,
)
if (freshHintClose !== null) freshHintClose.props.onClick()
hintCloseTree = await settle('page-hint-close', page.Component, pageProps)
check(
  'dismissing the hint hides it and remembers the choice',
  findClass(hintCloseTree, 'dsh-cg-build-hint') === null &&
    storageData.get('dsh-chat-search.settingsHintDismissed') === '2',
  findClass(hintCloseTree, 'dsh-cg-build-hint') === null ? 'hint hidden' : 'hint still visible',
)
const hintGoneTree = await settle('page-hint-gone', page.Component, pageProps)
check('a dismissed hint never appears again', findClass(hintGoneTree, 'dsh-cg-build-hint') === null)
check('recent history is hidden while results are shown', findNode(pageTree, 'dsh-cg-recent') === null)
const findTag = (node, tag) => {
  if (node === null || node === undefined || node === false) return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findTag(child, tag)
      if (found !== null) return found
    }
    return null
  }
  if (typeof node !== 'object') return null
  if (node.type === tag) return node
  if (node.props && node.props.children !== undefined) return findTag(node.props.children, tag)
  return null
}
check('session title shown', pagePlain.includes('侧边栏宽度调整'), pageText.slice(0, 300))
check('session path shown', pageText.includes('work/demo'))
check('session hit count shown', pageText.includes('5 处命中'), pageText.slice(0, 300))
check('expand and collapse controls shown', pageText.includes('全部展开') && pageText.includes('全部收起'))
check('question group shown', pageText.includes('第 1 轮'))
check('paragraph row shown', pageText.includes('第 1 段'), pageText.slice(0, 400))
check('snippet shown', pagePlain.includes('我已经调整了侧边栏宽度'), pageText.slice(0, 400))
check('hit count shown', pageText.includes('2 处'))
check('output file chip', pageText.includes('sb.css'))
check('input file chip', pageText.includes('notes.md'))
check('stats line shown', pageText.includes('1 个会话 · 1 个问题 · 1 个段落'), pageText.slice(0, 300))
check('file row is labelled', pageText.includes('文件'), pageText.slice(0, 400))
check('refresh control shown', pageText.includes('刷新索引'))
check('active scope hint shown', pageText.includes('任一命中'))
check(
  'the global results no longer carry a legend line',
  findNode(pageTree, 'dsh-cg-legend') === null &&
    !pagePlain.includes('点击段落即可跳转并高亮') &&
    !pagePlain.includes('↗ 点击跳到该段落'),
  pageText.slice(0, 400),
)
check('paragraph rows advertise the jump', findAll(pageTree, 'dsh-cg-go').length > 0)

const sessionTitle = findNode(pageTree, 'dsh-cg-session-title')
check('session title highlights the match', sessionTitle !== null && findTag(sessionTitle, 'mark') !== null)

const paragraphButton = findNode(pageTree, 'dsh-cg-para')
check('paragraph row is clickable', paragraphButton !== null)
if (paragraphButton !== null) paragraphButton.props.onClick()
check('click opens the session', opened.length === 1 && opened[0].sessionId === 's1', JSON.stringify(opened))
check(
  'jump carries the sequence and kind',
  opened.length === 1 && opened[0].jump !== null && opened[0].jump.seq === 2 && opened[0].jump.kind === 'paragraph',
  JSON.stringify(opened[0] && opened[0].jump),
)
check(
  'jump carries the query and scope for the panel mirror',
  opened.length === 1 && opened[0].jump.query === '侧边栏' && opened[0].jump.scope === 'all',
  JSON.stringify(opened[0] && opened[0].jump),
)
check(
  'jump carries the text anchor and turn',
  opened.length === 1 && opened[0].jump.anchor === '我已经调整了侧边栏宽度。' && opened[0].jump.turn === 1,
  JSON.stringify(opened[0] && opened[0].jump),
)
check(
  'jump carries the paragraph anchor for the selection marker',
  opened.length === 1 && opened[0].jump.paragraph === '我已经调整了侧边栏宽度。',
  JSON.stringify(opened[0] && opened[0].jump),
)
check(
  'jump mirrors the page filter window into the panel',
  opened.length === 1 && opened[0].jump.filters !== undefined && opened[0].jump.filters.turns === 30,
  JSON.stringify(opened[0] && opened[0].jump),
)
check(
  'jump selects the first hit of the paragraph by default',
  opened.length === 1 &&
    opened[0].jump.hit !== null &&
    opened[0].jump.hit.hitText === '侧边栏' &&
    opened[0].jump.hitIndex === 0,
  JSON.stringify(opened[0] && opened[0].jump.hit),
)
/* A global mark is individually clickable: it must carry its own occurrence, not a bare row jump. */
const globalSnippet = paragraphButton === null ? null : findNode(paragraphButton, 'dsh-cg-snippet')
const globalMark = globalSnippet === null ? null : findTag(globalSnippet, 'mark')
check('global snippet hits are individually clickable', globalMark !== null && typeof globalMark.props.onClick === 'function')
if (globalMark !== null && typeof globalMark.props.onClick === 'function') {
  globalMark.props.onClick({ stopPropagation() {} })
}
check(
  'clicking a snippet hit carries that occurrence',
  opened.length === 2 &&
    opened[1].jump.hit !== null &&
    opened[1].jump.hitIndex === 0 &&
    opened[1].jump.hit.hitText === '侧边栏',
  JSON.stringify(opened[1] && opened[1].jump),
)

/* Returning to the page with a remembered result revalidates in the background; showing a
   "检索中…" pulse there made a healthy page look stuck. */
searchDelayMs = 900
renderComponent('page-silent', page.Component, pageProps)
await new Promise((resolve) => setTimeout(resolve, 460))
const silentTree = renderComponent('page-silent', page.Component, pageProps)
check(
  're-entering with a remembered result revalidates without a loading pulse',
  findAllInClass(silentTree, 'dsh-cg-pulse').length === 0 && flatten(silentTree).join('|').includes('侧边栏'),
  flatten(silentTree).join('|').slice(-300),
)
const silentTreeView = findNode(silentTree, 'dsh-cg-tree')
check(
  'revalidation keeps the remembered results undimmed',
  silentTreeView !== null && silentTreeView.props['data-loading'] === 'false',
  silentTreeView === null ? 'no tree' : String(silentTreeView.props['data-loading']),
)
check(
  'returning to global results never reuses the panel blue mapping',
  findAllInClass(silentTree, 'dsh-cg-para--picked').length === 0 &&
    findAllInClass(silentTree, 'dsh-csearch-hitmark--picked').length === 0,
)
await new Promise((resolve) => setTimeout(resolve, 900))
searchDelayMs = 0
await settle('page-silent', page.Component, pageProps)

/* A bounded corpus must say so; the warning is separate from the result-count truncated notice. */
searchCoverageOverride = {
  ...defaultCoverage,
  eligibleSessions: 405,
  indexedSessions: 400,
  excludedSubagents: 2,
  excludedArchived: 3,
  sessionLimitHit: true,
  incomplete: true,
}
renderComponent('page-capped', page.Component, pageProps)
await new Promise((resolve) => setTimeout(resolve, 500))
const cappedTree = await settle('page-capped', page.Component, pageProps)
const cappedText = flatten(cappedTree).join('|')
check(
  'the coverage warning names the session cap and its counts',
  cappedText.includes('会话数达到上限：已索引 400 / 405 个会话，较早的会话未参与搜索'),
  cappedText.slice(-500),
)
check('the incomplete coverage uses the warning style', findAllInClass(cappedTree, 'dsh-cg-coverage--warn').length === 1)
check(
  'the coverage notice also names excluded archived sessions',
  cappedText.includes('已排除 3 个已归档会话') && !cappedText.includes('可在插件设置中开启'),
  cappedText.slice(-500),
)
check(
  'the version Settings button stays in the title, not in the coverage notice',
  findClass(cappedTree, 'dsh-cg-coverage-settings') === null && findClass(cappedTree, 'dsh-cg-build-link') !== null,
)
searchCoverageOverride = null

/* Archived sessions stay searchable, but every result is read-only and says why. */
const archivedName = 'page-archived'
let archivedTree = await settle(archivedName, page.Component, pageProps)
const archivedInput = findNode(archivedTree, 'dsh-cg-input')
if (archivedInput !== null) archivedInput.props.onChange({ target: { value: '侧边栏 归档' } })
archivedTree = await settle(archivedName, page.Component, pageProps)
const archivedText = flatten(archivedTree).join('|')
check(
  'an archived session result carries the archived badge',
  findNode(archivedTree, 'dsh-cg-archived-badge') !== null && archivedText.includes('已归档'),
  archivedText.slice(0, 400),
)
check(
  'the archived notice is a separate banner with lock affordances',
  findNode(archivedTree, 'dsh-cg-archived-banner') !== null &&
    findAllInClass(archivedTree, 'dsh-cg-archived-lock').length === 2,
  archivedText.slice(0, 500),
)
check(
  'the result explanation counts the archived sessions shown',
  archivedText.includes('含 1 个已归档会话') && !archivedText.includes('（只读）'),
  archivedText.slice(0, 600),
)
check(
  'an archived result explains why it cannot be opened',
  archivedText.includes('已归档会话无法打开，结果仅供查看。如需跳转，请先在 DSH 中取消归档。'),
  archivedText.slice(0, 600),
)
check('archived results have no session open button', findNode(archivedTree, 'dsh-cg-open') === null)
check('archived questions have no jump button', findNode(archivedTree, 'dsh-cg-jump-btn') === null)
check('archived paragraphs have no jump icons', findAllInClass(archivedTree, 'dsh-cg-go').length === 0)
const archivedRows = findAllInClass(archivedTree, 'dsh-cg-para--readonly')
check(
  'archived paragraphs render as read-only rows',
  archivedRows.length === 2 && archivedRows.every((row) => typeof row.props.onClick !== 'function'),
  JSON.stringify(archivedRows.map((row) => typeof row.props.onClick)),
)
const archivedSnippet = findNode(archivedTree, 'dsh-cg-snippet')
const archivedMark = archivedSnippet === null ? null : findTag(archivedSnippet, 'mark')
check(
  'archived snippet hits are not clickable',
  archivedSnippet !== null && archivedMark !== null && typeof archivedMark.props.onClick !== 'function',
)
const archivedRestoreInput = findNode(archivedTree, 'dsh-cg-input')
if (archivedRestoreInput !== null) archivedRestoreInput.props.onChange({ target: { value: '侧边栏' } })
await settle(archivedName, page.Component, pageProps)

// #endregion

// #region real open path -------------------------------------------------------

/* The page's own injected opener: clicking "打开" must reach uiWorkspace.openSession. */
const liveProps = {
  ...page.options.inject(),
  t,
  useSessions: (selector) => selector({ byId: {} }),
}
let liveTree = await settle('page-live', page.Component, liveProps)
const liveInput = findNode(liveTree, 'dsh-cg-input')
if (liveInput !== null) liveInput.props.onChange({ target: { value: '侧边栏' } })
liveTree = await settle('page-live', page.Component, liveProps)
const openButton = findNode(liveTree, 'dsh-cg-open')
check('session open button rendered', openButton !== null)
if (openButton !== null) openButton.props.onClick()
/* The switch is held briefly so the always-visible acknowledgement mask can paint first. */
await new Promise((resolve) => setTimeout(resolve, 220))
check('open button reaches uiWorkspace.openSession', openedSessions.length === 1 && openedSessions[0] === 's1', JSON.stringify(openedSessions))

/* Close that transition before the mask cases below start from a clean state. */
const watcherEntry = byName('conversation.session.header.utilities').find((entry) => String(entry.options.id).endsWith(':open'))
renderComponent('watcher-prime', watcherEntry.Component, {
  sessionId: 's1',
  useSession: (selector) => selector({ openState: 'open' }),
})

// #endregion

// #region blocking jump mask ----------------------------------------------------

const overlay = byName('shell.overlay').find((entry) => entry.options.id === 'conversation-search:opening')
check('no frame overlay jump mask is registered', overlay === undefined)
const watcher = byName('conversation.session.header.utilities').find((entry) => String(entry.options.id).endsWith(':open'))
check('opening watcher registered', watcher !== undefined)
const runner = byName('conversation.session.header.utilities').find((entry) => String(entry.options.id).endsWith(':jump'))
check('jump runner registered', runner !== undefined)

const jumpPageProps = { ...page.options.inject(), t, useSessions: (selector) => selector({ byId: {} }) }
let jumpPage = await settle('page-jump', page.Component, jumpPageProps)
const jumpInput = findNode(jumpPage, 'dsh-cg-input')
if (jumpInput !== null) jumpInput.props.onChange({ target: { value: '侧边栏' } })
jumpPage = await settle('page-jump', page.Component, jumpPageProps)
/* Pick the file row explicitly: without the old bounded picked class, findNode would return
   the text row (paragraph 1) instead of the row this test used before (paragraph 2). */
const jumpParagraph = findAllInClass(jumpPage, 'dsh-cg-para').find((row) =>
  flatten(row).join('|').includes('文件'),
) ?? null
if (jumpParagraph !== null) jumpParagraph.props.onClick()

/* The page locks and owns the mask at once: a global jump must always acknowledge the click. */
const immediateJumpPage = renderComponent('page-jump', page.Component, jumpPageProps)
check(
  'the global page locks its search controls as soon as the jump starts',
  immediateJumpPage.props['data-jumping'] === 'true' &&
    findNode(immediateJumpPage, 'dsh-cg-input') !== null &&
    findNode(immediateJumpPage, 'dsh-cg-input').props.disabled === true,
  String(immediateJumpPage.props['data-jumping']),
)
const immediateMask = findNode(immediateJumpPage, 'dsh-jump-mask')
check(
  'the global page paints its mask from the first render of a jump',
  immediateMask !== null &&
    flatten(immediateMask).join('|').includes('正在打开会话并定位…'),
)
const openTripwire = findNode(immediateJumpPage, 'dsh-cg-open')
if (openTripwire !== null) openTripwire.props.onClick()

await new Promise((resolve) => setTimeout(resolve, 300))
jumpPage = renderComponent('page-jump', page.Component, jumpPageProps)
const pageMask = findNode(jumpPage, 'dsh-jump-mask')
const globalMaskText = pageMask === null ? '' : flatten(pageMask).join('|')
check(
  'the global search page paints its own mask after a perceptible wait',
  pageMask !== null &&
    globalMaskText.includes('正在打开会话并定位…') &&
    globalMaskText.includes('侧边栏宽度调整 · 第 1 轮'),
  globalMaskText,
)
check('the mask is scoped to the global page root', findNode(jumpPage, 'dsh-cg-page') === jumpPage && pageMask !== null)
check('the wait mask is a live progress status', pageMask !== null && pageMask.props.role === 'status' && pageMask.props['aria-live'] === 'polite')
check('the global page paints exactly one mask', findAllInClass(jumpPage, 'dsh-jump-mask').length === 1)
/* A second entry click must not replace the jump already in flight. */
check('the locked page ignored the second entry click', globalMaskText.includes('正在打开会话并定位…'), globalMaskText)

/* The mask moves to the locating copy; its N is the paragraph index, not the turn number. */
if (runner !== undefined) {
  renderComponent('runner-wait', runner.Component, {
    sessionId: 's1',
    useChat: (selector) => selector({ order: [], nodes: new Map() }),
    useSession: (selector) => selector({ hasMore: false }),
    requestThrough: () => {},
  })
}
jumpPage = renderComponent('page-jump', page.Component, jumpPageProps)
const locateMask = findNode(jumpPage, 'dsh-jump-mask')
const locateMaskText = locateMask === null ? '' : flatten(locateMask).join('|')
check(
  'the mask switches to the paragraph copy after the Session opens',
  locateMaskText.includes('正在定位到第 2 段…') && locateMaskText.includes('侧边栏宽度调整 · 第 1 轮'),
  locateMaskText,
)

const jumpPanelProps = { ...panelProps, sessionId: 's1', ...bodyRegistration.options.inject('s1') }
let jumpPanel = renderComponent('panel-wait', bodyRegistration.Component, jumpPanelProps)
jumpPanel = renderComponent('panel-wait', bodyRegistration.Component, jumpPanelProps)
const jumpPanelRoot = findNode(jumpPanel, 'dsh-csearch-root')
check(
  'the search panel also locks while the global jump is still locating',
  jumpPanelRoot !== null &&
    jumpPanelRoot.props['data-jumping'] === 'true' &&
    findNode(jumpPanel, 'dsh-csearch-input') !== null &&
    findNode(jumpPanel, 'dsh-csearch-input').props.disabled === true,
)
const panelMask = findNode(jumpPanel, 'dsh-jump-mask')
check(
  'the panel mask covers the search header and results from the panel root',
  findNode(jumpPanel, 'dsh-csearch-stage') === null &&
    panelMask !== null &&
    findNode(findNode(jumpPanel, 'dsh-csearch-body'), 'dsh-jump-mask') === null,
)
check(
  'the session search panel paints its own scoped mask after a global jump opens it',
  panelMask !== null &&
    jumpPanelRoot !== null &&
    findAllInClass(jumpPanelRoot, 'dsh-jump-mask').length === 1 &&
    flatten(panelMask).join('|').includes('正在定位到第 2 段…'),
  panelMask === null ? 'no mask' : flatten(panelMask).join('|'),
)

/* Ending the transition must clear both the mask and the lock. */
if (runner !== undefined) {
  renderComponent('runner-wait', runner.Component, {
    sessionId: 'other',
    useChat: (selector) => selector({ order: [], nodes: new Map() }),
    useSession: (selector) => selector({ hasMore: false }),
    requestThrough: () => {},
  })
}
renderComponent('watcher-failed', watcher.Component, {
  sessionId: 's1',
  useSession: (selector) => selector({ openState: 'error' }),
})
jumpPage = renderComponent('page-jump', page.Component, jumpPageProps)
check('the global mask clears when the transition ends', findNode(jumpPage, 'dsh-jump-mask') === null)
jumpPanel = renderComponent('panel-wait', bodyRegistration.Component, jumpPanelProps)
const unlockedPanelRoot = findNode(jumpPanel, 'dsh-csearch-root')
check(
  'the panel unlocks and its mask clears when the transition ends',
  unlockedPanelRoot !== null &&
    unlockedPanelRoot.props['data-jumping'] === 'false' &&
    findNode(jumpPanel, 'dsh-jump-mask') === null &&
    findNode(jumpPanel, 'dsh-csearch-input') !== null &&
    findNode(jumpPanel, 'dsh-csearch-input').props.disabled !== true,
  unlockedPanelRoot === null ? 'no root' : String(unlockedPanelRoot.props['data-jumping']),
)

/* A panel-started jump that has to wait for a row/history uses the same mask and the same lock. */
let localPanel = await settle('local-panel', bodyRegistration.Component, panelProps)
const localPanelInput = findNode(localPanel, 'dsh-csearch-input')
if (localPanelInput !== null) localPanelInput.props.onChange({ target: { value: '侧边栏' } })
localPanel = await settle('local-panel', bodyRegistration.Component, panelProps)
const localItem = findAllInClass(localPanel, 'dsh-csearch-item')[0] ?? null
check('a panel result is available to start a local wait', localItem !== null)
if (localItem !== null) localItem.props.onClick()
const localLockedPanel = renderComponent('local-panel', bodyRegistration.Component, panelProps)
check(
  'a panel-started wait locks the panel immediately',
  findNode(localLockedPanel, 'dsh-csearch-root') !== null &&
    findNode(localLockedPanel, 'dsh-csearch-root').props['data-jumping'] === 'true',
)
check('the local wait does not flash the mask before the delay', findNode(localLockedPanel, 'dsh-jump-mask') === null)
await new Promise((resolve) => setTimeout(resolve, 300))
const localMaskedPanel = renderComponent('local-panel', bodyRegistration.Component, panelProps)
const localMask = findNode(localMaskedPanel, 'dsh-jump-mask')
const localMaskText = localMask === null ? '' : flatten(localMask).join('|')
check(
  'a panel-started wait uses the same blocking mask with its own paragraph number',
  localMask !== null &&
    findNode(localMaskedPanel, 'dsh-csearch-root') !== null &&
    findAllInClass(localMaskedPanel, 'dsh-jump-mask').length === 1 &&
    localMaskText.includes('正在定位到第 1 段…'),
  localMaskText,
)
check(
  'the separate header loading line stays hidden while the panel mask is visible',
  !flatten(localMaskedPanel).join('|').replace(/\|/g, '').includes('加载中…'),
  flatten(localMaskedPanel).join('|').slice(0, 240),
)
/* Let the pending pick give up; both its mask and its lock must clear with the error. */
await new Promise((resolve) => setTimeout(resolve, 1500))
localPanel = await settle('local-panel', bodyRegistration.Component, panelProps)
const localEndedPanel = renderComponent('local-panel', bodyRegistration.Component, panelProps)
check(
  'a failed panel-started wait clears the mask and unlocks the panel',
  findNode(localEndedPanel, 'dsh-jump-mask') === null &&
    findNode(localEndedPanel, 'dsh-csearch-root') !== null &&
    findNode(localEndedPanel, 'dsh-csearch-root').props['data-jumping'] === 'false',
  flatten(localEndedPanel).join('|').slice(-200),
)

// #endregion

// #region find shortcut --------------------------------------------------------

const findDefinition = shortcutDefinitions.find((definition) => definition.id === 'conversation-search.find')
check('find shortcut registered', findDefinition !== undefined, JSON.stringify(shortcutDefinitions.map((d) => d.id)))
check(
  'find shortcut avoids the host Ctrl+F and binds Ctrl/Cmd+Alt+K',
  findDefinition !== undefined &&
    findDefinition.defaults['desktop:windows'].code === 'KeyK' &&
    findDefinition.defaults['desktop:windows'].modifiers.includes('alt') &&
    findDefinition.defaults['desktop:windows'].modifiers.includes('primary'),
  findDefinition === undefined ? 'no definition' : JSON.stringify(findDefinition.defaults['desktop:windows']),
)
check(
  'find shortcut declares every platform profile',
  findDefinition !== undefined &&
    ['desktop:macos', 'desktop:windows', 'desktop:linux', 'web:macos', 'web:windows', 'web:linux'].every(
      (profile) => findDefinition.defaults[profile] !== undefined,
    ),
  findDefinition === undefined ? 'no definition' : JSON.stringify(Object.keys(findDefinition.defaults)),
)
const resolution = findDefinition === undefined ? null : findDefinition.resolve()
check('find shortcut resolves as handled', resolution !== null && resolution.status === 'handled', JSON.stringify(resolution))
if (resolution !== null && resolution.status === 'handled') resolution.run()
check('find shortcut opens the search tab', openedTabs.includes('conversation-search'), JSON.stringify(openedTabs))

/* Ctrl+Alt+Q is taken in this mock. The plugin must NOT move itself to another key: it registers
   the command with no default (still listed and bindable) and reports who owns the combo. */
const globalDefinition = shortcutDefinitions.find((definition) => definition.id === 'conversation-search.global')
check('global shortcut registered', globalDefinition !== undefined, JSON.stringify(shortcutDefinitions.map((d) => d.id)))
check(
  'an owned default leaves the command unbound',
  globalDefinition !== undefined && Object.keys(globalDefinition.defaults).length === 0,
  globalDefinition === undefined ? 'no definition' : JSON.stringify(globalDefinition.defaults),
)
check(
  'a bound global command declares every platform profile',
  globalDefinition !== undefined &&
    (Object.keys(globalDefinition.defaults).length === 0 ||
      Object.keys(globalDefinition.defaults).length === 6),
  globalDefinition === undefined ? 'no definition' : JSON.stringify(Object.keys(globalDefinition.defaults)),
)

/* Escape is intentionally not ours: the right-sidebar host closes every tab with Ctrl+W and owns
   that tooltip, so the panel must not intercept the key. */
const escCalls = []
const escProps = {
  ...panelProps,
  closeTab: () => escCalls.push('fallback'),
  useTabInfo: () => ({ tab: { id: 'tab-under-test', actions: { close: () => escCalls.push('seat') } } }),
}
const escTree = await settle('panel-escape', bodyRegistration.Component, escProps)
const escRoot = findNode(escTree, 'dsh-csearch-root')
if (escRoot !== null && typeof escRoot.props.onKeyDown === 'function') {
  let prevented = false
  escRoot.props.onKeyDown({
    key: 'Escape',
    preventDefault: () => {
      prevented = true
    },
    stopPropagation: () => {},
  })
  check('Escape is left to the host', escCalls.length === 0 && !prevented, JSON.stringify(escCalls))
}

// #endregion

// #region file rows and page memory ------------------------------------------

const panelFileProps = {
  ...bodyRegistration.options.inject('session-1'),
  t,
  sessionId: 'session-1',
  useChat,
  useSession,
  requestOlder: () => true,
}
let panelFileTree = await settle('panel-file', bodyRegistration.Component, panelFileProps)
const panelFileInput = findNode(panelFileTree, 'dsh-csearch-input')
if (panelFileInput !== null) panelFileInput.props.onChange({ target: { value: 'sb.css' } })
panelFileTree = await settle('panel-file', bodyRegistration.Component, panelFileProps)
const panelFileText = flatten(panelFileTree).join('|')
check('panel finds a file name', panelFileText.includes('sb.css'), panelFileText.slice(0, 400))
check('panel labels the file row', panelFileText.includes('文件'), panelFileText.slice(0, 400))

if (pageInput !== null) pageInput.props.onChange({ target: { value: '' } })
pageTree = await settle('page', page.Component, pageProps)
const idleText = flatten(pageTree).join('|')
check('recent searches are offered', idleText.includes('最近搜索') && idleText.includes('侧边栏'), idleText.slice(0, 400))
const idleBar = findNode(pageTree, 'dsh-cg-bar')
const idleState = findNode(pageTree, 'dsh-cg-state')
check(
  'recent history sits in a single row directly under the search bar',
  idleBar !== null &&
    findNode(idleBar, 'dsh-cg-recent') !== null &&
    (idleState === null || !flatten(idleState).join('|').includes('最近搜索')),
)
const recentClearButton = findNode(pageTree, 'dsh-cg-recent-clear')
check(
  'recent searches offer a compact clear icon',
  recentClearButton !== null && recentClearButton.props['aria-label'] === '清除历史',
)
if (recentClearButton !== null) {
  /* The Host can be busy indexing; the icon must still empty the row immediately. */
  clearRecentDelayMs = 1200
  recentClearButton.props.onClick()
  const optimisticTree = renderComponent('page', page.Component, pageProps)
  check(
    'clearing shows at once instead of waiting for the Host round-trip',
    flatten(optimisticTree).join('|').includes('暂无搜索记录') &&
      findAllInClass(optimisticTree, 'dsh-cg-recent-item').length === 0,
    flatten(optimisticTree).join('|').slice(-200),
  )
  pageTree = await settle('page', page.Component, pageProps)
}
const clearedIdleText = flatten(pageTree).join('|')
check('the clear action asks the Host to clear history', clearRecentCalls === 1, String(clearRecentCalls))
check(
  'clearing keeps the recent title and shows the empty state',
  clearedIdleText.includes('最近搜索') &&
    clearedIdleText.includes('暂无搜索记录') &&
    findNode(pageTree, 'dsh-cg-recent-clear') === null &&
    findAllInClass(pageTree, 'dsh-cg-recent-item').length === 0,
  clearedIdleText.slice(0, 400),
)

// #endregion

// #region filter window --------------------------------------------------------

/* The panel starts from the default window, so the 40-day-old Turn is out of scope. */
const panelOldProps = {
  ...bodyRegistration.options.inject('session-1'),
  t,
  sessionId: 'session-1',
  useChat,
  useSession,
  requestOlder: () => true,
}
let panelOldTree = await settle('panel-old', bodyRegistration.Component, panelOldProps)
const panelOldInput = findNode(panelOldTree, 'dsh-csearch-input')
if (panelOldInput !== null) panelOldInput.props.onChange({ target: { value: '远古标记' } })
panelOldTree = await settle('panel-old', bodyRegistration.Component, panelOldProps)
const panelOldText = flatten(panelOldTree).join('|')
check('the default window hides an old Turn', !panelOldText.includes('远古标记的回复'), panelOldText.slice(0, 400))
check('the panel shows preset chips', findAllInClass(panelOldTree, 'dsh-filter-chip').length >= 3)
check('the panel has no extra summary layer above the fields', findNode(panelOldTree, 'dsh-filter-toggle') === null)

/* Custom is the only mode that reveals the raw dates. */
const chipsOf = (tree) => findAllInClass(tree, 'dsh-filter-chip')
const chipByText = (tree, text) => chipsOf(tree).find((node) => flatten(node).join('').includes(text)) || null
const customChip = chipByText(panelOldTree, '自定义')
if (customChip !== null) customChip.props.onClick()
panelOldTree = await settle('panel-old', bodyRegistration.Component, panelOldProps)
const dateInputs = () => findAllInClass(panelOldTree, 'dsh-filter-input').filter((node) => node.props.type === 'date')
check('choosing custom reveals the date fields', dateInputs().length === 2, String(dateInputs().length))
check('the turn count field is present', findAllInClass(panelOldTree, 'dsh-filter-input').some((node) => node.props.type === 'number'))

let dateFields = dateInputs()
if (dateFields.length === 2) {
  dateFields[0].props.onChange({ target: { value: '' } })
  panelOldTree = await settle('panel-old', bodyRegistration.Component, panelOldProps)
  dateFields = dateInputs()
  dateFields[1].props.onChange({ target: { value: '' } })
  panelOldTree = await settle('panel-old', bodyRegistration.Component, panelOldProps)
  const numberField = findAllInClass(panelOldTree, 'dsh-filter-input').find((node) => node.props.type === 'number') || null
  if (numberField !== null) numberField.props.onChange({ target: { value: '' } })
  panelOldTree = await settle('panel-old', bodyRegistration.Component, panelOldProps)
}
const clearedText = flatten(panelOldTree).join('|')
check('clearing the window exposes the old Turn', clearedText.replace(/\|/g, '').includes('远古标记的回复内容'), clearedText.slice(0, 400))

/* Changed values are marked blue and only then does the reset become clickable. */
let freshFilterTree = await settle('panel-filters', bodyRegistration.Component, panelProps)
const freshReset = findNode(freshFilterTree, 'dsh-filter-reset')
check('reset is disabled while the window is untouched', freshReset !== null && freshReset.props.disabled === true, freshReset === null ? 'no reset' : String(freshReset.props.disabled))
const freshCustom = chipByText(freshFilterTree, '自定义')
if (freshCustom !== null) freshCustom.props.onClick()
freshFilterTree = await settle('panel-filters', bodyRegistration.Component, panelProps)
const freshDate = findAllInClass(freshFilterTree, 'dsh-filter-input').find((node) => node.props.type === 'date') || null
if (freshDate !== null) freshDate.props.onChange({ target: { value: '2026-01-01' } })
const changedFilterTree = await settle('panel-filters', bodyRegistration.Component, panelProps)
const changedDates = findAllInClass(changedFilterTree, 'dsh-filter-input').filter((node) => node.props.type === 'date')
check(
  'a changed date is marked as modified',
  changedDates.some((node) => String(node.props.className).includes('dsh-filter-input--modified')),
  changedDates.map((node) => node.props.className).join(' / '),
)
const changedReset = findNode(changedFilterTree, 'dsh-filter-reset')
check('reset becomes clickable after a change', changedReset !== null && changedReset.props.disabled === false, changedReset === null ? 'no reset' : String(changedReset.props.disabled))
check('a changed window carries no 已自定义 label', !flatten(changedFilterTree).join('|').includes('已自定义'), flatten(changedFilterTree).join('|').slice(0, 220))

/* Typing a segmented date emits partial values; never swap start/end until the field is committed. */
const dateOrderName = 'panel-date-order'
let dateOrderTree = await settle(dateOrderName, bodyRegistration.Component, panelProps)
const orderCustomChip = chipByText(dateOrderTree, '自定义')
if (orderCustomChip !== null) orderCustomChip.props.onClick()
dateOrderTree = await settle(dateOrderName, bodyRegistration.Component, panelProps)
const orderDateInputs = () => findAllInClass(dateOrderTree, 'dsh-filter-input').filter((node) => node.props.type === 'date')
let orderFields = orderDateInputs()
check('date-order regression has both date inputs', orderFields.length === 2, String(orderFields.length))
if (orderFields.length === 2) {
  orderFields[0].props.onChange({ target: { value: '2026-11-09' } })
  dateOrderTree = await settle(dateOrderName, bodyRegistration.Component, panelProps)
  orderFields = orderDateInputs()
  orderFields[1].props.onChange({ target: { value: '2026-01-28' } })
  dateOrderTree = await settle(dateOrderName, bodyRegistration.Component, panelProps)
  orderFields = orderDateInputs()
  check(
    'a partial end-date month does not rewrite the start date',
    orderFields[0].props.value === '2026-11-09' && orderFields[1].props.value === '2026-01-28',
    `${orderFields[0].props.value} / ${orderFields[1].props.value}`,
  )
  orderFields[1].props.onChange({ target: { value: '2026-11-28' } })
  dateOrderTree = await settle(dateOrderName, bodyRegistration.Component, panelProps)
  orderFields = orderDateInputs()
  check(
    'typing the second month digit keeps both dates intact',
    orderFields[0].props.value === '2026-11-09' && orderFields[1].props.value === '2026-11-28',
    `${orderFields[0].props.value} / ${orderFields[1].props.value}`,
  )
  orderFields[1].props.onChange({ target: { value: '2026-01-28' } })
  dateOrderTree = await settle(dateOrderName, bodyRegistration.Component, panelProps)
  orderFields = orderDateInputs()
  check(
    'an inverted draft range is left alone while typing',
    orderFields[0].props.value === '2026-11-09' && orderFields[1].props.value === '2026-01-28',
    `${orderFields[0].props.value} / ${orderFields[1].props.value}`,
  )
  orderFields[1].props.onBlur({ target: { value: '2026-01-28' } })
  dateOrderTree = await settle(dateOrderName, bodyRegistration.Component, panelProps)
  orderFields = orderDateInputs()
  check(
    'blurring an inverted range corrects start and end together',
    orderFields[0].props.value === '2026-01-28' && orderFields[1].props.value === '2026-11-09',
    `${orderFields[0].props.value} / ${orderFields[1].props.value}`,
  )
  orderFields[0].props.onChange({ target: { value: '2026-12-01' } })
  dateOrderTree = await settle(dateOrderName, bodyRegistration.Component, panelProps)
  orderFields = orderDateInputs()
  orderFields[0].props.onKeyDown({ key: 'Enter', target: { value: '2026-12-01' } })
  dateOrderTree = await settle(dateOrderName, bodyRegistration.Component, panelProps)
  orderFields = orderDateInputs()
  check(
    'Enter also commits and corrects an inverted date range',
    orderFields[0].props.value === '2026-11-09' && orderFields[1].props.value === '2026-12-01',
    `${orderFields[0].props.value} / ${orderFields[1].props.value}`,
  )
}

const pageFilterBar = findNode(pageTree, 'dsh-filters')
check('the page shows the filter bar', pageFilterBar !== null, flatten(pageTree).join('|').slice(0, 300))
check(
  'the page request carries the window',
  lastSearchBody !== null && lastSearchBody.filters !== undefined && lastSearchBody.filters.turns === 30,
  JSON.stringify(lastSearchBody),
)

// #endregion

// #region mirrored search and panel scope --------------------------------------

/* A panel scope limits which side of the exchange is searched. */
const scopeProps = {
  ...bodyRegistration.options.inject('session-1'),
  t,
  sessionId: 'session-1',
  useChat,
  useSession,
  requestOlder: () => true,
}
let scopeTree = await settle('panel-scope', bodyRegistration.Component, scopeProps)
const scopeInput = findNode(scopeTree, 'dsh-csearch-input')
if (scopeInput !== null) scopeInput.props.onChange({ target: { value: '侧边栏' } })
scopeTree = await settle('panel-scope', bodyRegistration.Component, scopeProps)
check(
  'scope chips appear with a query',
  findAll(scopeTree, 'dsh-csearch-scope').length === 3,
  String(findAll(scopeTree, 'dsh-csearch-scope').length),
)
check('the default scope shows both sides', flatten(scopeTree).join('|').replace(/\|/g, '').includes('我已经调整了侧边栏宽度'))
check('panel rows advertise the jump', findAll(scopeTree, 'dsh-csearch-go').length > 0)

const scopeChips = findAll(scopeTree, 'dsh-csearch-scope')
if (scopeChips.length === 3) {
  scopeChips[1].props.onClick()
  scopeTree = await settle('panel-scope', bodyRegistration.Component, scopeProps)
}
const questionOnlyText = flatten(scopeTree).join('|')
const questionOnlyPlain = questionOnlyText.replace(/\|/g, '')
check('the question-only scope drops replies', !questionOnlyPlain.includes('我已经调整了侧边栏宽度'), questionOnlyText.slice(0, 300))
check(
  'the question-only scope keeps the question',
  questionOnlyPlain.includes('帮我把右侧边栏的宽度调整一下'),
  questionOnlyText.slice(0, 300),
)

// #endregion

// #region panel opener ---------------------------------------------------------

const openerEntry = byName('conversation.session.header.utilities').find((entry) => String(entry.options.id).endsWith(':panel'))
check('panel opener registered', openerEntry !== undefined)
if (openerEntry !== undefined) {
  openedTabs.length = 0
  page.options.inject().openTarget(
    's9',
    {
      seq: 9,
      kind: 'paragraph',
      words: ['锚点'],
      anchor: '锚点段落',
      paragraph: '锚点段落',
      turn: 3,
      query: '锚点',
      scope: 'all',
      filters: { since: '', until: '', turns: 3 },
    },
    '测试会话',
  )
  check('a jump opens the tab immediately', openedTabs.includes('conversation-search'), JSON.stringify(openedTabs))

  openedTabs.length = 0
  renderComponent('panel-opener', openerEntry.Component, {
    ...openerEntry.options.inject('s9'),
    sessionId: 's9',
    useSession: (selector) => selector({ openState: 'open' }),
  })
  check(
    'the opener re-issues the tab once the Session reports open',
    openedTabs.includes('conversation-search'),
    JSON.stringify(openedTabs),
  )
}

// #endregion

// #region mirrored jump keeps the picked row and hit --------------------------

/* The query from a global jump is applied by an effect, but it is not the reader typing:
   the next query change must not clear the picked row or the keyword markers. */
page.options.inject().openTarget(
  'session-mirror',
  {
    seq: 2,
    kind: 'paragraph',
    words: ['侧边栏'],
    anchor: '我已经调整了侧边栏宽度。',
    paragraph: '我已经调整了侧边栏宽度。',
    index: 1,
    turn: 1,
    query: '侧边栏',
    scope: 'all',
    filters: { mode: 'all', days: 14, since: '', until: '', turns: 0, rolling: false, savedOn: '' },
    hit: { index: 0, context: '我已经调整了侧边栏宽度。', hitText: '侧边栏', beforeLength: 6 },
    hitIndex: 0,
  },
  '镜像测试会话',
)
const mirroredProps = {
  ...bodyRegistration.options.inject('session-mirror'),
  t,
  sessionId: 'session-mirror',
  useChat,
  useSession,
}
const mirroredTree = await settle('panel-mirror', bodyRegistration.Component, mirroredProps)
const mirroredInput = findNode(mirroredTree, 'dsh-csearch-input')
check(
  'mirror applies the global query',
  mirroredInput !== null && mirroredInput.props.value === '侧边栏',
  mirroredInput === null ? 'no input' : String(mirroredInput.props.value),
)
check(
  'mirror keeps the picked result row',
  findAllInClass(mirroredTree, 'dsh-csearch-item--picked').length === 1,
  String(findAllInClass(mirroredTree, 'dsh-csearch-item--picked').length),
)
check(
  'mirror marks the jumped hit blue in the snippet',
  findAllInClass(mirroredTree, 'dsh-csearch-hitmark--picked').length === 1,
  String(findAllInClass(mirroredTree, 'dsh-csearch-hitmark--picked').length),
)

/* "检索中…" is useful for a slow request, but a healthy in-memory search returns before a
   screen-reader or eye can perceive it. Give it a grace period instead of flashing on every
   query change (the round-trip through a jump made the flash especially noticeable). */
let loadTree = await settle('page-load-old', page.Component, pageProps)
let loadInput = findNode(loadTree, 'dsh-cg-input')
if (loadInput !== null) loadInput.props.onChange({ target: { value: '旧结果' } })
loadTree = await settle('page-load-old', page.Component, pageProps)
searchDelayMs = 900
loadInput = findNode(loadTree, 'dsh-cg-input')
if (loadInput !== null) loadInput.props.onChange({ target: { value: '新结果' } })
renderComponent('page-load-new', page.Component, pageProps)
await new Promise((resolve) => setTimeout(resolve, 620))
const earlyLoadTree = renderComponent('page-load-new', page.Component, pageProps)
check(
  'a pending fast search does not flash the loading pulse',
  findAllInClass(earlyLoadTree, 'dsh-cg-pulse').length === 0,
  String(findAllInClass(earlyLoadTree, 'dsh-cg-pulse').length),
)
await new Promise((resolve) => setTimeout(resolve, 280))
const slowLoadTree = renderComponent('page-load-new', page.Component, pageProps)
check(
  'a search still pending after the grace period shows its loading pulse',
  findAllInClass(slowLoadTree, 'dsh-cg-pulse').length === 1,
  String(findAllInClass(slowLoadTree, 'dsh-cg-pulse').length),
)
await new Promise((resolve) => setTimeout(resolve, 550))
await settle('page-load-new', page.Component, pageProps)
searchDelayMs = 0

/* Chinese input methods feed romanized composition text through onChange. Searching those
   intermediate strings both pollutes recent history and makes a legitimate "检索中…" pulse. */
let compTree = renderComponent('page-composition', page.Component, pageProps)
let compInput = findNode(compTree, 'dsh-cg-input')
if (compInput === null) {
  check('the global input is available for the IME test', false)
} else {
  lastSearchBody = null
  compInput.props.onCompositionStart()
  compTree = renderComponent('page-composition', page.Component, pageProps)
  compInput = findNode(compTree, 'dsh-cg-input')
  compInput.props.onChange({ target: { value: 'fang an' } })
  compTree = renderComponent('page-composition', page.Component, pageProps)
  await new Promise((resolve) => setTimeout(resolve, 500))
  check(
    'IME composition text does not start a search',
    lastSearchBody === null,
    JSON.stringify(lastSearchBody),
  )
  compInput = findNode(compTree, 'dsh-cg-input')
  compInput.props.onCompositionEnd({ target: { value: '方案' } })
  compTree = renderComponent('page-composition', page.Component, pageProps)
  await new Promise((resolve) => setTimeout(resolve, 600))
  await settle('page-composition', page.Component, pageProps)
  check(
    'the committed IME text is what gets searched',
    lastSearchBody !== null && lastSearchBody.query === '方案',
    JSON.stringify(lastSearchBody),
  )
}

/* Long-wait UX: a visible search that is still waiting explains itself after the normal fast path.
   A previous result must remain clearly labelled as old, and the notice must clear when the real
   response arrives. This tests presentation only; the DSH Host stall itself is not simulated. */
let slowTree = renderComponent('page-slow', page.Component, pageProps)
slowTree = await settle('page-slow', page.Component, pageProps)
let slowInput = findNode(slowTree, 'dsh-cg-input')
check('slow wait test can access the global input', slowInput !== null)
if (slowInput !== null) slowInput.props.onChange({ target: { value: '' } })
slowTree = await settle('page-slow', page.Component, pageProps)
holdNextSearch = true
slowInput = findNode(slowTree, 'dsh-cg-input')
if (slowInput !== null) slowInput.props.onChange({ target: { value: '等待中的搜索' } })
renderComponent('page-slow', page.Component, pageProps)
await new Promise((resolve) => setTimeout(resolve, 1600))
const fastEnoughTree = renderComponent('page-slow', page.Component, pageProps)
check(
  'a search waiting less than the slow threshold has no long-wait notice',
  findAllInClass(fastEnoughTree, 'dsh-cg-slow').length === 0,
  String(findAllInClass(fastEnoughTree, 'dsh-cg-slow').length),
)
await new Promise((resolve) => setTimeout(resolve, 1500))
const slowWaitTree = renderComponent('page-slow', page.Component, pageProps)
const slowWaitText = flatten(slowWaitTree).join('|').replace(/\|/g, '')
const slowWaitView = findClass(slowWaitTree, 'dsh-cg-slow')
check(
  'a visible search pending past the threshold explains that DSH has not answered',
  slowWaitView !== null &&
    slowWaitText.includes('搜索仍在等待 DSH 响应') &&
    slowWaitText.includes('搜索请求已发出，正在等待 DSH 返回。') &&
    slowWaitText.includes('DSH 可能正在处理会话数据'),
  slowWaitText.slice(0, 320),
)
check(
  'the slow-wait notice is a polite live status and does not mention an old result when there is none',
  slowWaitView !== null &&
    slowWaitView.props.role === 'status' &&
    slowWaitView.props['aria-live'] === 'polite' &&
    !slowWaitText.includes('下方仍是上一次搜索的结果'),
  slowWaitView === null ? 'no notice' : JSON.stringify(slowWaitView.props),
)
check('the slow-wait test actually holds the in-flight search', releaseHeldSearch !== null)
if (releaseHeldSearch !== null) {
  const release = releaseHeldSearch
  releaseHeldSearch = null
  release()
}
slowTree = await settle('page-slow', page.Component, pageProps)
check(
  'the slow-wait notice clears when the real result arrives',
  findAllInClass(slowTree, 'dsh-cg-slow').length === 0 && findNode(slowTree, 'dsh-cg-tree') !== null,
  flatten(slowTree).join('|').slice(0, 240),
)

holdNextSearch = true
slowInput = findNode(slowTree, 'dsh-cg-input')
if (slowInput !== null) slowInput.props.onChange({ target: { value: '新的搜索' } })
renderComponent('page-slow', page.Component, pageProps)
await new Promise((resolve) => setTimeout(resolve, 3100))
const staleWaitTree = renderComponent('page-slow', page.Component, pageProps)
const staleWaitText = flatten(staleWaitTree).join('|').replace(/\|/g, '')
check(
  'slow-wait notice labels results on screen as the previous search, not the current one',
  findAllInClass(staleWaitTree, 'dsh-cg-slow').length === 1 &&
    staleWaitText.includes('下方仍是上一次搜索的结果，不是本次搜索的结果。') &&
    staleWaitText.includes('结果返回后会自动更新，无需重复搜索'),
  staleWaitText.slice(0, 360),
)
check(
  'the stale-result case is waiting on the new query, not replaying the old one',
  lastSearchBody !== null && lastSearchBody.query === '新的搜索',
  JSON.stringify(lastSearchBody),
)
if (releaseHeldSearch !== null) {
  const release = releaseHeldSearch
  releaseHeldSearch = null
  release()
}
slowTree = await settle('page-slow', page.Component, pageProps)
check(
  'the stale-result warning clears once the new result replaces the old tree',
  findAllInClass(slowTree, 'dsh-cg-slow').length === 0 && findNode(slowTree, 'dsh-cg-tree') !== null,
  flatten(slowTree).join('|').slice(0, 240),
)

// #endregion

if (failures.length > 0) {
  console.error('FAILURES:\n - ' + failures.join('\n - '))
  process.exit(1)
}
console.log('PASS: registrations, in-conversation panel, global page tree, and click-through')
