/**
 * Headless test for the Host half of dsh-chat-search: the corpus fold, the scope
 * semantics, the filter window, and the route envelope.
 *
 * Run: node test/host.mjs
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply, createIndex, inject } from '../index.js'

/* History lives under the profile; point the plugin at a throwaway one for this run. */
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-recent-'))
process.env.DSH_PROFILE_DIR = profileDir

const failures = []
const check = (label, condition, detail) => {
  if (!condition) failures.push(label + (detail === undefined ? '' : ' — ' + detail))
}

/** Every fixture Turn lands "just now" unless it asks for an older timestamp. */
const NOW = Date.now()
const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

/** One session log: title, then human questions and assistant replies. */
function makeSession(id, title, cwd, turns, extraHeader) {
  const events = []
  let seq = 0
  const push = (type, data, time) => {
    events.push({ type, seq: seq++, time: typeof time === 'number' ? time : NOW - MINUTE, data })
  }
  for (const turn of turns) {
    const at = typeof turn.at === 'number' ? turn.at : NOW - MINUTE
    if (turn.user !== undefined) {
      push(
        'user/message',
        {
          content: [
            { type: 'text', text: turn.user },
            ...(turn.files || []).map((name) => ({ type: 'file', attachment: { kind: 'file', name } })),
          ],
          source: { kind: 'user', rpcId: 'rpc-' + seq },
        },
        at,
      )
    }
    for (const reply of turn.replies || []) {
      const content = [{ type: 'reasoning', text: 'internal thinking' }]
      if (typeof reply.text === 'string') content.push({ type: 'text', text: reply.text })
      for (const path of reply.files || []) {
        content.push({ type: 'tool-call', id: 'call-' + seq, name: 'write', arguments: JSON.stringify({ path }) })
      }
      for (const call of reply.calls || []) {
        content.push({ type: 'tool-call', id: 'call-' + seq, name: call.name, arguments: JSON.stringify(call.args) })
      }
      push('assistant/message', { message: { content } }, at)
    }
  }
  if (title !== null) push('session/title', { title }, NOW)
  return { id, header: { id, createdAt: 1000, cwd, ...(extraHeader || {}) }, events }
}

/**
 * One Session log written by a release that records Turn boundaries: `turn/start` carries the
 * Turn number the conversation UI shows, and each reply repeats it.
 */
function makeTurnSession(id, title, turns) {
  const events = []
  let seq = 0
  let clock = NOW - MINUTE
  const push = (type, data, at) => {
    events.push({ type, seq: seq++, time: typeof at === 'number' ? at : clock, data })
  }
  for (const turn of turns) {
    push('turn/start', { turn: turn.number }, turn.at)
    for (const user of turn.users || []) {
      push('user/message', { content: [{ type: 'text', text: user }], source: { kind: 'user', rpcId: 'rpc-' + seq } }, turn.at)
    }
    for (const reply of turn.replies || []) {
      push('assistant/message', { turn: turn.number, step: 1, message: { content: [{ type: 'text', text: reply }] } }, turn.at)
    }
    push('turn/end', { turn: turn.number }, turn.at)
  }
  if (title !== null) push('session/title', { title }, NOW)
  return { id, header: { id, createdAt: 1000, cwd: 'C:/work/turns' }, events }
}

const logs = [
  makeSession('s1', '侧边栏宽度调整', 'C:/work/demo', [
    {
      user: '帮我把右侧边栏的宽度调整一下，并让文件树默认展开。',
      replies: [{ text: '我已经调整了侧边栏宽度。\n\n具体做法是修改 sb-width 变量，并缓存用户偏好。', files: ['src/sb.css'] }],
    },
    {
      user: '再加一个侧边栏折叠按钮，宽度要记住。',
      replies: [
        { text: '侧边栏折叠按钮已添加，宽度会持久化。' },
        { calls: [{ name: 'read', args: { file_path: 'docs/guide.md' } }] },
        { calls: [{ name: 'apply_patch', args: { patch: '*** Begin Patch\n*** Update File: src/panel.ts\n@@\n-old\n+new\n*** End Patch' } }] },
      ],
    },
  ]),
  makeSession('s2', '文件树默认展开', 'C:/work/other', [
    {
      user: '文件树能不能默认展开？',
      files: ['notes.md'],
      replies: [{ text: '文件树现在默认展开，展开状态会保存。' }],
    },
  ]),
  makeSession('s3', null, 'C:/work/third', [
    { user: '帮我写一个排序函数。', replies: [{ text: '这是快速排序的实现。' }] },
  ]),
  /* One old Turn and one recent Turn: the filter tests below need both. */
  makeSession('s4', '筛选验证', 'C:/work/filter', [
    { at: NOW - 40 * DAY, user: '远古记录的锚点词语', replies: [{ text: '这条回复里有远古记录的锚点词语。' }] },
    { at: NOW - 2 * DAY, user: '近期记录的独特标记', replies: [{ text: '这条回复里有近期记录的独特标记。' }] },
  ]),
  /* Turn-aware log: two questions in Turn 2, and a Turn without any user message. */
  makeTurnSession('s5', '轮次一致验证', [
    {
      number: 1,
      users: ['第一问的锚点'],
      replies: ['甲段内容在这里。\n\n乙段内容在这里。'],
    },
    {
      number: 2,
      users: ['第二问的锚点', '补充提问的锚点'],
      replies: ['丙段内容在这里。'],
    },
    {
      number: 3,
      replies: ['无提问轮的段落锚点。'],
    },
  ]),
  /* Turn numbers with gaps: an aborted Turn leaves no row, but the numbers stay real. */
  makeTurnSession('s6', '轮次间隙验证', [
    { number: 1, users: ['间隙一的提问'], replies: ['丁段回复。'] },
    { number: 4, users: ['间隙四的提问'], replies: ['戊段回复。'] },
    { number: 9, users: ['间隙九的提问'], replies: ['己段回复。'] },
  ]),
  /* A subagent child: excluded by default, visible with includeSubagents. */
  makeSession(
    's7',
    '子代理专属任务',
    'C:/work/demo',
    [{ user: '子代理独有的检索词：量子调度', replies: [{ text: '子代理回复：量子调度已完成。' }] }],
    { origin: 'subagent', parentSession: 's1', delegationDepth: 1 },
  ),
  /* A fork: has a parentSession but is not a subagent, so it must stay visible by default. */
  makeSession(
    's8',
    '分叉的顶层会话',
    'C:/work/demo',
    [{ user: '分叉会话独有词：银河流转', replies: [{ text: '分叉会话回复：银河流转。' }] }],
    { parentSession: 's1', delegationDepth: 0 },
  ),
]

/* s3 is archived in the workspace registry throughout the main fixture. */
const archivedSessionIds = ['s3']
const registered = []
const ctx = {
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  get(name) {
    if (name === 'sessionQuery') {
      return {
        async listSessions() {
          return logs.map((log) => ({ header: log.header, live: false, persisted: true }))
        },
        async readSession(id) {
          const log = logs.find((entry) => entry.id === id)
          if (log === undefined) throw new Error('missing ' + id)
          return { header: log.header, inheritedEventCount: 0, events: log.events }
        },
      }
    }
    if (name === 'sessions') return { get: () => undefined, list: () => [] }
    if (name === 'workspaceRegistry') {
      return {
        get archivedSessionIds() {
          return archivedSessionIds
        },
      }
    }
    return undefined
  },
  webServer: {
    register(route) {
      registered.push(route)
      return () => {}
    },
  },
  logger: { warn() {} },
}

check('inject lists the required Host services', Array.isArray(inject) && inject.includes('sessionQuery') && inject.includes('webServer'))
apply(ctx)
check('one route registered', registered.length === 1, String(registered.length))
check('route path', registered[0] && registered[0].path === '/conversation-search/api', registered[0] && registered[0].path)
check('route kind', registered[0] && registered[0].kind === 'prefix')

/** One POST to the registered handler. */
async function postTo(route, body) {
  const text = JSON.stringify(body)
  const req = {
    method: 'POST',
    url: '/conversation-search/api',
    headers: {},
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(text)
    },
  }
  let status = 0
  let payload = ''
  const res = {
    statusCode: 0,
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value
    },
    end(chunk) {
      status = this.statusCode
      payload = String(chunk || '')
    },
  }
  await route.handler(req, res)
  return { status, body: JSON.parse(payload || 'null') }
}
const post = (body) => postTo(registered[0], body)

const optionReply = await post({ action: 'options' })
check(
  'options endpoint reports the plugin defaults',
  optionReply.status === 200 &&
    optionReply.body.value.options.defaultDays === 14 &&
    optionReply.body.value.options.defaultTurns === 30 &&
    optionReply.body.value.options.backgroundIndex === true &&
    optionReply.body.value.options.diskCache === true &&
    optionReply.body.value.options.chatCtrlF === true &&
    optionReply.body.value.options.includeSubagents === false &&
    optionReply.body.value.options.includeArchived === true,
  JSON.stringify(optionReply.body),
)

// #region scope semantics ------------------------------------------------------

const all = await post({ action: 'search', query: '侧边栏', scope: 'all' })
check('all: 200', all.status === 200, String(all.status))
check('all: ok envelope', all.body.ok === true)
const allValue = all.body.value
check('all: only s1 returned', allValue.sessions.length === 1, JSON.stringify(allValue.sessions.map((s) => s.id)))
check('all: session title matched', allValue.sessions[0].matched === true)
check('all: two question groups', allValue.sessions[0].questions.length === 2, String(allValue.sessions[0].questions.length))
check('all: question text matched', allValue.sessions[0].questions[0].matched === true)
check('all: first reply paragraph kept', allValue.sessions[0].questions[0].paragraphs.length >= 1)
check(
  'all: paragraph skips the non-matching one',
  allValue.sessions[0].questions[0].paragraphs.every((p) => p.text.includes('侧边栏')),
  JSON.stringify(allValue.sessions[0].questions[0].paragraphs.map((p) => p.text)),
)
check(
  'all: text rows carry no file payload',
  allValue.sessions[0].questions[0].paragraphs.every((p) => p.kind !== 'text' || p.outputFiles.length === 0),
  JSON.stringify(allValue.sessions[0].questions[0].paragraphs.map((p) => [p.kind, p.outputFiles])),
)
check(
  'all: stats counted',
  allValue.stats.sessions === 1 && allValue.stats.questions === 2 && allValue.stats.archivedSessions === 0,
  JSON.stringify(allValue.stats),
)
check(
  'all: stats report the cache counters',
  typeof allValue.stats.cacheHits === 'number' && typeof allValue.stats.cacheCandidates === 'number',
  JSON.stringify({ hits: allValue.stats.cacheHits, candidates: allValue.stats.cacheCandidates }),
)
const defaultCoverage = allValue.stats.coverage
check(
  'coverage: default excludes the subagent but keeps the fork',
  defaultCoverage !== null &&
    defaultCoverage.eligibleSessions === 7 &&
    defaultCoverage.indexedSessions === 7 &&
    defaultCoverage.excludedSubagents === 1 &&
    defaultCoverage.excludedArchived === 0 &&
    defaultCoverage.incomplete === false,
  JSON.stringify(defaultCoverage),
)

const subagentByDefault = await post({ action: 'search', query: '量子调度', scope: 'all' })
check(
  'subagent sessions are excluded by default',
  subagentByDefault.body.value.sessions.length === 0,
  JSON.stringify(subagentByDefault.body.value.stats),
)
const forkByDefault = await post({ action: 'search', query: '银河流转', scope: 'all' })
check(
  'a parentSession alone does not hide a forked session',
  forkByDefault.body.value.sessions.length === 1 && forkByDefault.body.value.sessions[0].id === 's8',
  JSON.stringify(forkByDefault.body.value.sessions.map((s) => s.id)),
)

const sessionOnly = await post({ action: 'search', query: '侧边栏', scope: 'session' })
check('session scope: only the title hit', sessionOnly.body.value.sessions.length === 1)
check(
  'session scope: no question or paragraph rows',
  sessionOnly.body.value.sessions[0].questions.length === 0,
  JSON.stringify(sessionOnly.body.value.sessions[0].questions),
)
check('session scope: keeps the totals for context', sessionOnly.body.value.sessions[0].questionTotal === 2)

const questionOnly = await post({ action: 'search', query: '折叠', scope: 'question' })
check('question scope: one session', questionOnly.body.value.sessions.length === 1)
check('question scope: one question', questionOnly.body.value.sessions[0].questions.length === 1)
check('question scope: question flagged', questionOnly.body.value.sessions[0].questions[0].matched === true)
check('question scope: no paragraphs', questionOnly.body.value.sessions[0].questions[0].paragraphs.length === 0)

const paragraphOnly = await post({ action: 'search', query: 'sb-width', scope: 'paragraph' })
check('paragraph scope: one paragraph', paragraphOnly.body.value.stats.paragraphs === 1, JSON.stringify(paragraphOnly.body.value.stats))
check('paragraph scope: parent question is not a hit', paragraphOnly.body.value.sessions[0].questions[0].matched === false)
check('paragraph scope: snippet window', paragraphOnly.body.value.sessions[0].questions[0].paragraphs[0].text.includes('sb-width'))

const andQuery = await post({ action: 'search', query: '侧边栏 折叠', scope: 'all' })
check('AND: only the second question survives', andQuery.body.value.stats.questions === 1, JSON.stringify(andQuery.body.value.stats))
check('AND: title no longer matches alone', andQuery.body.value.sessions[0].matched === false)

const inputFile = await post({ action: 'search', query: '文件树', scope: 'all' })
check('input files: s2 found', inputFile.body.value.sessions.some((s) => s.id === 's2'))
check(
  'input files: attachment title carried',
  JSON.stringify(inputFile.body.value.sessions.find((s) => s.id === 's2').questions[0].inputFiles).includes('notes.md'),
  JSON.stringify(inputFile.body.value.sessions.find((s) => s.id === 's2').questions[0].inputFiles),
)

const miss = await post({ action: 'search', query: '绝对不存在的词', scope: 'all' })
check('miss: empty list', miss.body.value.sessions.length === 0)

const blank = await post({ action: 'search', query: '   ', scope: 'all' })
check('blank: empty result', blank.body.value.sessions.length === 0 && blank.body.value.stats.indexed === 0)

const badScope = await post({ action: 'search', query: '侧边栏', scope: 'nonsense' })
check('unknown scope falls back to all', badScope.body.value.scope === 'all', badScope.body.value.scope)

const method = await post({ action: 'search' })
check('empty action body still answers', method.status === 200)

// #region file names ----------------------------------------------------------

const fileParagraphHit = await post({ action: 'search', query: 'sb.css', scope: 'paragraph' })
const fileRow = fileParagraphHit.body.value.sessions[0].questions[0].paragraphs.find((p) => p.kind === 'file')
check('paragraph scope matches a file name', fileRow !== undefined, JSON.stringify(fileParagraphHit.body.value.stats))
check('file row names the match', fileRow !== undefined && fileRow.matchedFiles[0] === 'sb.css', JSON.stringify(fileRow && fileRow.matchedFiles))
check('file row is not a text match', fileRow !== undefined && fileRow.textMatched === false)
check('file row carries the file for display', fileRow !== undefined && fileRow.outputFiles.includes('sb.css'))

const attachmentHit = await post({ action: 'search', query: 'notes.md', scope: 'question' })
check('question scope matches an attachment name', attachmentHit.body.value.sessions.length === 1, JSON.stringify(attachmentHit.body.value.stats))
check(
  'attachment hit reports the name',
  JSON.stringify(attachmentHit.body.value.sessions[0].questions[0].matchedFiles).includes('notes.md'),
)
check('attachment hit is not a text match', attachmentHit.body.value.sessions[0].questions[0].textMatched === false)

const sessionScopeFile = await post({ action: 'search', query: 'sb.css', scope: 'session' })
check('session scope ignores file names', sessionScopeFile.body.value.sessions.length === 0, JSON.stringify(sessionScopeFile.body.value.stats))

const readPath = await post({ action: 'search', query: 'guide.md', scope: 'all' })
check('read-tool paths are indexed', readPath.body.value.sessions.length === 1, JSON.stringify(readPath.body.value.stats))
/* The performance baseline lives in the reply: index build, pure match, and total. */
check(
  'stats carry the timing baseline',
  typeof readPath.body.value.stats.buildMs === 'number' &&
    typeof readPath.body.value.stats.matchMs === 'number' &&
    typeof readPath.body.value.stats.tookMs === 'number',
  JSON.stringify(readPath.body.value.stats),
)

const patched = await post({ action: 'search', query: 'panel.ts', scope: 'paragraph' })
check('apply_patch paths are indexed', patched.body.value.stats.paragraphs >= 1, JSON.stringify(patched.body.value.stats))

const untitled = await post({ action: 'search', query: '排序', scope: 'all' })
const untitledSession = untitled.body.value.sessions[0]
check(
  'untitled session falls back to its first question',
  untitledSession !== undefined && String(untitledSession.displayTitle).startsWith('帮我写一个排序函数'),
  JSON.stringify(untitledSession && untitledSession.displayTitle),
)
check(
  'an archived session is returned with its archived marker',
  untitledSession !== undefined &&
    untitledSession.archived === true &&
    untitled.body.value.stats.archivedSessions === 1,
  JSON.stringify({
    archived: untitledSession && untitledSession.archived,
    archivedSessions: untitled.body.value.stats.archivedSessions,
  }),
)
check(
  'a normal session is not marked archived',
  allValue.sessions[0].archived === false,
  JSON.stringify(allValue.sessions[0].archived),
)
/* Archive state is read per request and part of the response cache key. */
archivedSessionIds.length = 0
const unarchived = await post({ action: 'search', query: '排序', scope: 'all' })
check(
  'unarchiving updates an existing cached query without a rebuild',
  unarchived.body.value.sessions.length === 1 &&
    unarchived.body.value.sessions[0].archived === false &&
    unarchived.body.value.stats.archivedSessions === 0,
  JSON.stringify(unarchived.body.value.sessions.map((session) => [session.id, session.archived])),
)
archivedSessionIds.push('s3')
const rearchived = await post({ action: 'search', query: '排序', scope: 'all' })
check(
  're-archiving updates the cached query again',
  rearchived.body.value.sessions.length === 1 &&
    rearchived.body.value.sessions[0].archived === true &&
    rearchived.body.value.stats.archivedSessions === 1,
  JSON.stringify(rearchived.body.value.sessions.map((session) => [session.id, session.archived])),
)

const refreshed = await post({ action: 'search', query: '侧边栏', scope: 'all', refresh: true })
check('refresh rebuilds and answers', refreshed.status === 200 && refreshed.body.ok === true)

/* The panel asks for one Session only; the corpus must honour that filter. */
const oneSession = await post({ action: 'search', query: '侧边栏', scope: 'all', sessionId: 's1' })
check(
  'sessionId keeps only that Session',
  oneSession.body.value.sessions.length === 1 && oneSession.body.value.sessions[0].id === 's1',
  JSON.stringify(oneSession.body.value.sessions.map((session) => session.id)),
)
const noSession = await post({ action: 'search', query: '侧边栏', scope: 'all', sessionId: 'nope' })
check('unknown sessionId yields nothing', noSession.body.value.sessions.length === 0, String(noSession.body.value.sessions.length))

/* A wider paragraph cap serves the "show all" click without a second endpoint. */
const capped = await post({ action: 'search', query: '侧边栏', scope: 'all', paragraphCap: 1 })
const cappedRows = capped.body.value.sessions[0].questions[0].paragraphs
check('paragraphCap bounds the returned rows', cappedRows.length <= 1, String(cappedRows.length))

/* The page polls status while the first build runs; it must report session counts. */
const statusNow = await post({ action: 'status' })
const statusValue = statusNow.body.value
check(
  'status reports build progress',
  statusValue.progress !== undefined && typeof statusValue.progress.total === 'number' && statusValue.progress.total >= 0,
  JSON.stringify(statusValue.progress),
)
check('status stays non-blocking', statusNow.status === 200, String(statusNow.status))

// #endregion

// #region turn numbering ------------------------------------------------------

const turnOne = await post({ action: 'search', query: '乙段', scope: 'paragraph' })
const turnOneSession = turnOne.body.value.sessions[0]
check(
  'turns: only the turn-aware Session matched',
  turnOne.body.value.sessions.length === 1 && turnOneSession.id === 's5',
  JSON.stringify(turnOne.body.value.sessions.map((s) => s.id)),
)
check('turns: the paragraph carries DSH Turn 1', turnOneSession.questions[0].number === 1, JSON.stringify(turnOneSession.questions[0].number))
check(
  'turns: paragraphs continue across one reply message',
  turnOneSession.questions[0].paragraphs[0].index === 2,
  JSON.stringify(turnOneSession.questions[0].paragraphs[0].index),
)

/* A file row names files; it must not take a paragraph number (the panel skips it the same way). */
const fileOnlyHit = await post({ action: 'search', query: 'sb.css', scope: 'paragraph' })
const fileOnlyParagraph = fileOnlyHit.body.value.sessions[0].questions[0].paragraphs[0]
check(
  'turns: a file row is not numbered',
  fileOnlyParagraph.kind === 'file' && fileOnlyParagraph.index === 0,
  JSON.stringify({ kind: fileOnlyParagraph.kind, index: fileOnlyParagraph.index }),
)
const afterFileHit = await post({ action: 'search', query: '具体做法', scope: 'paragraph' })
check(
  'turns: a text paragraph after a file row keeps its own number',
  afterFileHit.body.value.sessions[0].questions[0].paragraphs[0].index === 2,
  JSON.stringify(afterFileHit.body.value.sessions[0].questions[0].paragraphs[0].index),
)

const steering = await post({ action: 'search', query: '补充提问的锚点', scope: 'question' })
const steeringSession = steering.body.value.sessions[0]
check('turns: a second user message does not add a question row', steeringSession.questionTotal === 3, String(steeringSession.questionTotal))
check('turns: that message keeps Turn 2', steeringSession.questions[0].number === 2, String(steeringSession.questions[0].number))
check(
  'turns: the jump anchor is the message that matched',
  String(steeringSession.questions[0].anchor).includes('补充提问'),
  String(steeringSession.questions[0].anchor),
)

const emptyTurn = await post({ action: 'search', query: '无提问轮的段落锚点', scope: 'paragraph' })
const emptyQuestion = emptyTurn.body.value.sessions[0].questions[0]
check(
  'turns: a Turn without a user message stays searchable',
  emptyQuestion.number === 3 && emptyQuestion.paragraphs.length === 1,
  JSON.stringify([emptyQuestion.number, emptyQuestion.paragraphs.length]),
)
check('turns: it has no question text or question hit', emptyQuestion.matched === false && emptyQuestion.text === '')

/* A turn limit is counted in Turn numbers (maxTurn - N + 1), not in surviving rows. */
const gapWindow = await post({
  action: 'search',
  query: '己段回复',
  scope: 'paragraph',
  filters: { since: '', until: '', turns: 2 },
})
const gapQuestion = gapWindow.body.value.sessions[0] === undefined ? null : gapWindow.body.value.sessions[0].questions[0]
check(
  'turns: a 2-Turn window keeps the real Turn 9',
  gapQuestion !== null && gapQuestion.number === 9,
  JSON.stringify(gapQuestion && gapQuestion.number),
)
const gapDropped = await post({
  action: 'search',
  query: '戊段回复',
  scope: 'paragraph',
  filters: { since: '', until: '', turns: 2 },
})
check(
  'turns: the same window drops Turn 4',
  gapDropped.body.value.sessions.length === 0,
  JSON.stringify(gapDropped.body.value.sessions.map((s) => s.id)),
)

// #endregion

// #region recent queries ------------------------------------------------------

check('file row carries its turn', fileRow !== undefined && fileRow.turn === 1, JSON.stringify(fileRow && fileRow.turn))
check('file row carries its anchor', fileRow !== undefined && fileRow.anchor === 'sb.css', JSON.stringify(fileRow && fileRow.anchor))

const firstRecent = await post({ action: 'search', query: '侧边栏', scope: 'all' })
check(
  'search response carries history',
  Array.isArray(firstRecent.body.value.recent) && firstRecent.body.value.recent[0] === '侧边栏',
  JSON.stringify(firstRecent.body.value.recent),
)

const secondRecent = await post({ action: 'search', query: 'sb.css', scope: 'all' })
check('history keeps the newest first', secondRecent.body.value.recent[0] === 'sb.css', JSON.stringify(secondRecent.body.value.recent))
check('history keeps earlier entries', secondRecent.body.value.recent.includes('侧边栏'))

const listed = await post({ action: 'recent' })
check(
  'recent action returns the same list',
  JSON.stringify(listed.body.value.recent) === JSON.stringify(secondRecent.body.value.recent),
  JSON.stringify(listed.body.value.recent),
)

const historyFile = path.join(profileDir, 'plugin-data', 'conversation-search', 'recent.json')
check('history file written', fs.existsSync(historyFile), historyFile)

/* A fresh plugin instance reads the same file back: this is exactly what survives a restart. */
const routes2 = []
const ctx2 = {
  ...ctx,
  webServer: {
    register(definition) {
      routes2.push(definition)
      return () => {}
    },
  },
}
apply(ctx2, {
  defaultDays: 7,
  defaultTurns: 5,
  backgroundIndex: false,
  diskCache: false,
  chatCtrlF: false,
  includeSubagents: true,
})
let reloaded = ''
await routes2[0].handler(
  {
    method: 'POST',
    url: '/conversation-search/api',
    headers: {},
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(JSON.stringify({ action: 'recent' }))
    },
  },
  { statusCode: 0, setHeader() {}, end(chunk) { reloaded = String(chunk || '') } },
)
check('a fresh instance reads the persisted history', JSON.parse(reloaded).value.recent[0] === 'sb.css', reloaded.slice(0, 200))

let configured = ''
await routes2[0].handler(
  {
    method: 'POST',
    url: '/conversation-search/api',
    headers: {},
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(JSON.stringify({ action: 'options' }))
    },
  },
  { statusCode: 0, setHeader() {}, end(chunk) { configured = String(chunk || '') } },
)
const configuredOptions = JSON.parse(configured).value.options
check(
  'row config overrides the plugin options',
  configuredOptions.defaultDays === 7 &&
    configuredOptions.defaultTurns === 5 &&
    configuredOptions.backgroundIndex === false &&
    configuredOptions.diskCache === false &&
    configuredOptions.chatCtrlF === false &&
    configuredOptions.includeSubagents === true &&
    configuredOptions.includeArchived === true,
  configured,
)
const optInSubagent = await postTo(routes2[0], { action: 'search', query: '量子调度', scope: 'all' })
check(
  'includeSubagents opt-in indexes and returns the child',
  optInSubagent.body.value.sessions.length === 1 &&
    optInSubagent.body.value.sessions[0].id === 's7' &&
    optInSubagent.body.value.stats.coverage.excludedSubagents === 0 &&
    optInSubagent.body.value.stats.coverage.eligibleSessions === 8,
  JSON.stringify(optInSubagent.body.value.stats.coverage),
)

const clearedRecent = await post({ action: 'clear-recent' })
check(
  'clear-recent empties the history',
  clearedRecent.status === 200 &&
    Array.isArray(clearedRecent.body.value.recent) &&
    clearedRecent.body.value.recent.length === 0,
  JSON.stringify(clearedRecent.body),
)
const afterRecentClear = await post({ action: 'recent' })
check(
  'the recent action stays empty after clearing',
  afterRecentClear.body.value.recent.length === 0,
  JSON.stringify(afterRecentClear.body.value.recent),
)
check(
  'the cleared history is persisted as an empty array',
  Array.isArray(JSON.parse(fs.readFileSync(historyFile, 'utf8'))) &&
    JSON.parse(fs.readFileSync(historyFile, 'utf8')).length === 0,
  fs.readFileSync(historyFile, 'utf8'),
)

// #endregion

// #region warm-up and response cache -------------------------------------------

const warm = await post({ action: 'warm' })
check('warm returns the corpus size', typeof warm.body.value.sessions === 'number' && warm.body.value.sessions >= 4, JSON.stringify(warm.body.value))
check('warm reports a build time', typeof warm.body.value.buildMs === 'number', JSON.stringify(warm.body.value))

const firstCached = await post({ action: 'search', query: '侧边栏 折叠', scope: 'all', refresh: true })
const secondCached = await post({ action: 'search', query: '侧边栏 折叠', scope: 'all' })
check('a first search is computed', firstCached.body.value.stats.cached !== true, JSON.stringify(firstCached.body.value.stats))
check('an identical search is served from the cache', secondCached.body.value.stats.cached === true, JSON.stringify(secondCached.body.value.stats))
check(
  'the cached response keeps the same hits',
  JSON.stringify(secondCached.body.value.sessions) === JSON.stringify(firstCached.body.value.sessions),
  'sessions differ',
)
await post({ action: 'warm', refresh: true })
const staleReuse = await post({ action: 'search', query: '侧边栏 折叠', scope: 'all' })
check(
  'a repeated query is answered from the remembered result across an index version change',
  staleReuse.body.value.stats.cached === true &&
    JSON.stringify(staleReuse.body.value.sessions) === JSON.stringify(firstCached.body.value.sessions),
  JSON.stringify(staleReuse.body.value.stats),
)

// #endregion

// #region streaming live sessions defer their rebuild ----------------------------

/* A live Session's event count changes while a reply streams. Rebuilding its whole log on
   every 15s check kept a large corpus permanently busy; it must wait for a settled count. */
const gateNow = Date.now()
let fakeNow = gateNow
const gateEvents = logs[0].events.slice()
const gateIndex = createIndex({
  get(name) {
    if (name === 'sessionQuery') {
      return {
        async listSessions() {
          return [{ header: logs[0].header, live: true, persisted: false }]
        },
        async readSession() {
          return { header: logs[0].header, inheritedEventCount: 0, events: gateEvents }
        },
      }
    }
    if (name === 'sessions') {
      return {
        get: (id) => (id === logs[0].header.id ? { id, header: logs[0].header, snapshotEvents: () => gateEvents } : undefined),
        list: () => [{ id: logs[0].header.id, header: logs[0].header, snapshotEvents: () => gateEvents }],
      }
    }
    return undefined
  },
}, { includeSubagents: false, diskCache: false })

const originalNow = Date.now
Date.now = () => fakeNow
try {
  await gateIndex.ensure(false, true)
  const buildAfterInitial = gateIndex.buildId()
  gateEvents.push({ type: 'user/message', seq: gateEvents.length, time: gateNow, data: { content: [{ type: 'text', text: '流式新消息' }], source: { kind: 'user' } } })
  fakeNow = gateNow + 3000
  await gateIndex.ensure(false, true)
  check('a streaming live change is deferred', gateIndex.buildId() === buildAfterInitial, `${gateIndex.buildId()} vs ${buildAfterInitial}`)
  fakeNow = gateNow + 18000
  await gateIndex.ensure(false, true)
  check('a settled live change refreshes once', gateIndex.buildId() === buildAfterInitial + 1, `${gateIndex.buildId()} vs ${buildAfterInitial + 1}`)
  const gateEntry = gateIndex.current().get(logs[0].header.id)
  check(
    'an incremental live refresh picks up the appended message',
    gateEntry !== undefined &&
      gateEntry.questions.some((question) => question.parts.some((part) => part.text.includes('流式新消息'))),
  )
} finally {
  Date.now = originalNow
}

/* A first-time live parse can be heavy. It must yield so a timer (and the HTTP search that
   rides on the same host) can run instead of waiting for the whole Session to finish. */
const yieldSession = makeSession('yield-large', '大日志解析让出', 'C:/work/yield', [
  {
    user: '解析期间也要能响应搜索',
    replies: Array.from({ length: 180 }, () => ({ text: '内容段落 '.repeat(3000) })),
  },
])
const yieldIndex = createIndex({
  get(name) {
    if (name !== 'sessionQuery') return undefined
    return {
      listSessions: () => [{ header: yieldSession.header, live: false, persisted: true }],
      readSession: () => ({ header: yieldSession.header, inheritedEventCount: 0, events: yieldSession.events }),
    }
  },
}, { includeSubagents: false, diskCache: false })
let yieldLastTick = Date.now()
let yieldMaxGap = 0
const yieldTicker = setInterval(() => {
  const now = Date.now()
  yieldMaxGap = Math.max(yieldMaxGap, now - yieldLastTick)
  yieldLastTick = now
}, 5)
const yieldBuild = yieldIndex.ensure(false, true)
await yieldBuild
clearInterval(yieldTicker)
check('the large parse is long enough to exercise yielding', yieldIndex.buildMs() >= 25, String(yieldIndex.buildMs()))
check('a large parse does not block the host event loop for long', yieldMaxGap < 80, String(yieldMaxGap))

/* The real HTTP route must answer a search while a long rebuild is in flight. */
const contentionLogs = [logs[0]]
const contentionRoutes = []
apply({
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  get(name) {
    if (name === 'sessionQuery') {
      return {
        listSessions: () => contentionLogs.map((log) => ({ header: log.header, live: false, persisted: true })),
        readSession: (id) => {
          const log = contentionLogs.find((entry) => entry.id === id)
          if (log === undefined) throw new Error('missing ' + id)
          return { header: log.header, inheritedEventCount: 0, events: log.events }
        },
      }
    }
    if (name === 'sessions') return { list: () => [], get: () => undefined }
    return undefined
  },
  webServer: {
    register(definition) {
      contentionRoutes.push(definition)
      return () => {}
    },
  },
  logger: { warn() {} },
}, { backgroundIndex: false, diskCache: false, includeSubagents: false })

const contentionSearch = (refresh, query = '侧边栏') => postTo(contentionRoutes[0], {
  action: 'search',
  query,
  scope: 'all',
  ...(refresh ? { refresh: true } : {}),
})
await contentionSearch(false)
const contentionBig = makeSession('contention-big', '重建并发搜索', 'C:/work/contention', [
  {
    user: '重建时继续搜索',
    replies: Array.from({ length: 1500 }, () => ({ text: '内容段落 '.repeat(3000) })),
  },
])
contentionLogs.push(contentionBig)
const beforeRefresh = Date.now()
const refreshBuild = contentionSearch(true)
await new Promise((resolve) => setTimeout(resolve, 30))
const searchStarted = Date.now()
const duringSearch = await contentionSearch(false, '重建中的另一个关键词')
const duringMs = Date.now() - searchStarted
await refreshBuild
const refreshMs = Date.now() - beforeRefresh
check(
  'a real search answers during the long rebuild',
  duringSearch.status === 200 && duringMs < 120 && refreshMs > duringMs + 60,
  `during=${duringMs}ms refresh=${refreshMs}ms status=${duringSearch.status}`,
)
check(
  'a search during rebuild answers before waiting for history or filter persistence',
  duringSearch.status === 200 && duringSearch.body.value.recent === undefined,
  JSON.stringify(duringSearch.body.value.recent),
)
check(
  'the rebuild actually loaded the large Session',
  duringSearch.status === 200 && refreshMs >= 25,
  `refresh=${refreshMs}ms`,
)

// #endregion

// #region filter window -------------------------------------------------------

/** One local calendar date, `daysAgo` days before now. */
function dayString(daysAgo) {
  const date = new Date(NOW - daysAgo * DAY)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

const defaultWindow = await post({ action: 'search', query: '远古记录的锚点词语', scope: 'all' })
check('the default window drops a 40-day-old Turn', defaultWindow.body.value.sessions.length === 0, JSON.stringify(defaultWindow.body.value.stats))
check(
  'the response echoes the default window',
  defaultWindow.body.value.filters !== undefined && defaultWindow.body.value.filters.turns === 30,
  JSON.stringify(defaultWindow.body.value.filters),
)

const everything = await post({
  action: 'search',
  query: '远古记录的锚点词语',
  scope: 'all',
  filters: { since: '', until: '', turns: 0 },
})
check('cleared filters include the old Turn', everything.body.value.sessions.length === 1, JSON.stringify(everything.body.value.stats))

const lastTurnOnly = await post({
  action: 'search',
  query: '记录的',
  scope: 'all',
  filters: { since: '', until: '', turns: 1 },
})
check('the turn limit keeps only the newest Turn', lastTurnOnly.body.value.stats.questions === 1, JSON.stringify(lastTurnOnly.body.value.stats))
check(
  'a filtered Turn keeps its session ordinal',
  String(lastTurnOnly.body.value.sessions[0].questions[0].number) === '2',
  JSON.stringify(lastTurnOnly.body.value.sessions[0].questions[0].number),
)

const recentDates = await post({
  action: 'search',
  query: '记录的',
  scope: 'all',
  filters: { since: dayString(7), until: dayString(0), turns: 0 },
})
check('the date window keeps only the recent Turn', recentDates.body.value.stats.questions === 1, JSON.stringify(recentDates.body.value.stats))

const storedFilters = await post({ action: 'filters' })
check(
  'filters are persisted',
  storedFilters.body.value.filters !== undefined && storedFilters.body.value.filters.turns === 0,
  JSON.stringify(storedFilters.body.value.filters),
)

/* A window that was never customised follows today; a hand-picked range stays where it was put. */
const yesterday = dayString(1)
const rollingWindow = await post({
  action: 'search',
  query: '记录的',
  scope: 'all',
  filters: { since: dayString(14), until: dayString(1), turns: 0, rolling: true, savedOn: dayString(1) },
})
const rolledFilters = rollingWindow.body.value.filters
check(
  'a rolling window moves up to today',
  rolledFilters.until === dayString(0) && rolledFilters.since === dayString(13),
  JSON.stringify(rolledFilters),
)
const fixedWindow = await post({
  action: 'search',
  query: '记录的',
  scope: 'all',
  filters: { since: dayString(14), until: dayString(1), turns: 0, rolling: false, savedOn: '' },
})
const keptFilters = fixedWindow.body.value.filters
check(
  'a hand-picked window stays put',
  keptFilters.until === dayString(1) && keptFilters.since === dayString(14),
  JSON.stringify(keptFilters),
)
check('yesterday is before today', yesterday !== dayString(0), yesterday)

/* A fresh plugin instance reads the saved window back. */
const routes3 = []
apply({
  ...ctx,
  webServer: {
    register(definition) {
      routes3.push(definition)
      return () => {}
    },
  },
})
let savedWindow = ''
await routes3[0].handler(
  {
    method: 'POST',
    url: '/conversation-search/api',
    headers: {},
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(JSON.stringify({ action: 'filters' }))
    },
  },
  { statusCode: 0, setHeader() {}, end(chunk) { savedWindow = String(chunk || '') } },
)
check('a fresh instance reads the saved window', JSON.parse(savedWindow).value.filters.turns === 0, savedWindow.slice(0, 200))

/* ---- coverage: 405 eligible sessions hit the 400-session cap ---------------- */
const manyLogs = []
for (let index = 0; index < 405; index += 1) {
  manyLogs.push(
    makeSession('many-' + index, '批量会话 ' + index, 'C:/work/many', [
      { user: '覆盖探针 ' + index, replies: [{ text: '覆盖探针回复 ' + index }] },
    ]),
  )
}
const manyRoutes = []
apply(
  {
    ...ctx,
    get(name) {
      if (name === 'sessionQuery') {
        return {
          async listSessions() {
            return manyLogs.map((log) => ({ header: log.header, live: false, persisted: true }))
          },
          async readSession(id) {
            const log = manyLogs.find((entry) => entry.id === id)
            if (log === undefined) throw new Error('missing ' + id)
            return { header: log.header, inheritedEventCount: 0, events: log.events }
          },
        }
      }
      if (name === 'sessions') return { get: () => undefined, list: () => [] }
      return undefined
    },
    webServer: {
      register(definition) {
        manyRoutes.push(definition)
        return () => {}
      },
    },
  },
  { backgroundIndex: false, diskCache: false },
)
const cappedCoverage = (
  await postTo(manyRoutes[0], { action: 'search', query: '覆盖探针', scope: 'all' })
).body.value.stats.coverage
check(
  'coverage reports the 400-session cap instead of hiding it',
  cappedCoverage.eligibleSessions === 405 &&
    cappedCoverage.indexedSessions === 400 &&
    cappedCoverage.sessionLimitHit === true &&
    cappedCoverage.charLimitHit === false &&
    cappedCoverage.incomplete === true,
  JSON.stringify(cappedCoverage),
)

/* `listSessions()` can stall the host for 10+ seconds after a session has just been loaded
   (observed 14.1s in the 2026-12-27 00:34 reproduction). Periodic maintenance must reuse the
   last listing; an explicit 刷新索引 (force) is the place to enumerate persisted sessions again. */
const recordsCacheLog = makeSession('records-cache', '周期重建记录缓存', 'C:/work/records', [
  { user: '记录缓存探针', replies: [{ text: '记录缓存回复。' }] },
])
let recordListCalls = 0
const recordsCacheIndex = createIndex(
  {
    get(name) {
      if (name === 'sessionQuery') {
        return {
          async listSessions() {
            recordListCalls += 1
            return [{ header: recordsCacheLog.header, live: false, persisted: true }]
          },
          async readSession(id) {
            if (id !== recordsCacheLog.header.id) throw new Error('missing ' + id)
            return { header: recordsCacheLog.header, inheritedEventCount: 0, events: recordsCacheLog.events }
          },
        }
      }
      if (name === 'sessions') return { get: () => undefined, list: () => [] }
      return undefined
    },
  },
  { includeSubagents: false, diskCache: false },
)
const recordsCacheRealNow = Date.now
let recordsCacheNow = Date.now()
Date.now = () => recordsCacheNow
try {
  await recordsCacheIndex.ensure(false, true)
  check('the initial build enumerates persisted sessions', recordListCalls === 1, String(recordListCalls))
  recordListCalls = 0
  recordsCacheNow += 31_000
  await recordsCacheIndex.ensure(false, true)
  check('periodic maintenance reuses the cached session listing', recordListCalls === 0, String(recordListCalls))
  recordsCacheNow += 31_000
  await recordsCacheIndex.ensure(true, true)
  check('an explicit index refresh enumerates persisted sessions again', recordListCalls === 1, String(recordListCalls))
} finally {
  Date.now = recordsCacheRealNow
}

/* `snapshotEvents()` on a freshly loaded, huge live Session can hold the host thread for seconds.
   The maintainer must compare `seq` (cheap length) and use `readEvents()` when it really has to
   parse a changed live Session. */
const seqLog = makeSession('seq-signature', 'live 序号签名', 'C:/work/seq', [
  { user: '序号签名探针', replies: [{ text: '序号签名回复。' }] },
])
let seqSnapshotCalls = 0
const seqLive = {
  id: seqLog.header.id,
  header: seqLog.header,
  get seq() {
    return seqLog.events.length
  },
  snapshotEvents() {
    seqSnapshotCalls += 1
    return seqLog.events
  },
  readEvents: async () => seqLog.events,
}
const seqIndex = createIndex(
  {
    get(name) {
      if (name === 'sessions') {
        return {
          get: (id) => (id === seqLive.id ? seqLive : undefined),
          list: () => [seqLive],
        }
      }
      if (name === 'sessionQuery') {
        return {
          async listSessions() {
            return [{ header: seqLog.header, live: true, persisted: false }]
          },
          async readSession() {
            throw new Error('live session should not fall back to stored read')
          },
        }
      }
      return undefined
    },
  },
  { includeSubagents: false, diskCache: false },
)
const seqRealNow = Date.now
let seqNow = Date.now()
Date.now = () => seqNow
try {
  await seqIndex.ensure(false, true)
  check('a live Session is read through readEvents(), not a materialised snapshot', seqSnapshotCalls === 0, String(seqSnapshotCalls))
  seqNow += 31_000
  await seqIndex.ensure(false, true)
  check('liveChanged uses seq, never snapshotEvents', seqSnapshotCalls === 0, String(seqSnapshotCalls))
} finally {
  Date.now = seqRealNow
}

/* Excluding archived sessions is opt-out, parallel to the subagent switch. */
const archiveRoutes = []
apply(
  {
    ...ctx,
    webServer: {
      register(definition) {
        archiveRoutes.push(definition)
        return () => {}
      },
    },
  },
  { includeArchived: false, includeSubagents: false, backgroundIndex: false, diskCache: false },
)
const archivedOff = await postTo(archiveRoutes[0], { action: 'search', query: '排序', scope: 'all' })
check(
  'includeArchived:false leaves archived sessions out of the corpus',
  archivedOff.body.value.sessions.length === 0 &&
    archivedOff.body.value.stats.archivedSessions === 0 &&
    archivedOff.body.value.stats.coverage.excludedArchived === 1 &&
    archivedOff.body.value.stats.coverage.excludedSubagents === 1 &&
    archivedOff.body.value.stats.coverage.eligibleSessions === 6 &&
    archivedOff.body.value.stats.coverage.indexedSessions === 6,
  JSON.stringify(archivedOff.body.value.stats),
)
const archivedOffOrdinary = await postTo(archiveRoutes[0], { action: 'search', query: '侧边栏', scope: 'all' })
check(
  'excluding archived sessions keeps ordinary sessions searchable',
  archivedOffOrdinary.body.value.sessions.length === 1 && archivedOffOrdinary.body.value.sessions[0].archived === false,
  JSON.stringify(archivedOffOrdinary.body.value.sessions.map((session) => [session.id, session.archived])),
)
const archivedOffOptions = await postTo(archiveRoutes[0], { action: 'options' })
check(
  'the archived-session switch is reported as off',
  archivedOffOptions.body.value.options.includeArchived === false,
  JSON.stringify(archivedOffOptions.body.value.options),
)

fs.rmSync(profileDir, { recursive: true, force: true })

// #endregion

if (failures.length > 0) {
  console.error('FAILURES:\n - ' + failures.join('\n - '))
  process.exit(1)
}
console.log('PASS: host corpus fold, scope semantics, files, and envelope')
