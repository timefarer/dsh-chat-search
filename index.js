/**
 * Host half of the conversation-search bundle.
 *
 * The in-conversation panel searches what the browser has loaded; this half answers the
 * global search, which must cover EVERY stored Session. It reads the whole logical corpus
 * through `ctx.sessionQuery` (live history preferred, persisted logs otherwise), folds each
 * log into Session → question → paragraph, and serves one POST route for the Web page.
 *
 * The route is browser-only and loopback-bound like the rest of the GUI: it carries no
 * mutation, so a local reader gains nothing it could not read from the session logs.
 */

import { promises as fsPromises } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** One POST route; the client resolves it relative to the page's own base. */
const ROUTE_PATH = '/conversation-search/api'
/** The request is a small JSON document; anything larger is a wiring mistake. */
const MAX_BODY_BYTES = 128 * 1024
/** Corpus refreshes reuse parsed Sessions for this long. */
const INDEX_TTL_MS = 30_000
/** Wait this long after the Host starts before warming the index in the background. */
const STARTUP_WARM_DELAY_MS = 1_500
/** The background maintainer checks this often; `ensure()` itself decides whether to rebuild. */
const INDEX_MAINTAIN_INTERVAL_MS = 15_000
/** A hard floor between rebuilds, so a streaming reply cannot rebuild on every keystroke. */
const INDEX_MIN_AGE_MS = 2_500
/** A stored log has no cheap revision: its parsed entry is reused for this long between rebuilds.
    Kept equal to the index TTL so a finished Turn cannot stay invisible for minutes. */
const STORED_REUSE_MS = 30_000
/** Identical searches reuse their serialized result for this long. */
const RESPONSE_TTL_MS = 60_000
/** A repeated identical search may reuse its result this long while a fresh index builds. */
const STALE_RESPONSE_TTL_MS = 120_000
const MAX_RESPONSE_CACHE = 32
/** Sessions indexed at most (newest first), and the text budget across all of them. */
const MAX_SESSIONS = 400
const MAX_TOTAL_CHARS = 8_000_000
/** Guard against one pathological log monopolizing a rebuild. */
const MAX_EVENTS_PER_SESSION = 30_000
/** Caps on one response, so a broad query stays readable and cheap to render. */
const MAX_RESULT_SESSIONS = 30
const MAX_RESULT_QUESTIONS = 12
const MAX_RESULT_PARAGRAPHS = 8
const SNIPPET_CHARS = 150
const QUESTION_CHARS = 180
/** How many recent queries the page keeps, and where they survive a restart. */
const MAX_RECENT = 8
const RECENT_FILE = 'recent.json'
/** Filter defaults: the last two weeks and the last thirty turns of each Session. */
const FILTER_FILE = 'filters.json'
const DEFAULT_FILTER_DAYS = 14
const DEFAULT_FILTER_TURNS = 30
/** Defaults for the plugin-page options; a user's row config overrides them. */
const DEFAULT_OPTIONS = Object.freeze({
  defaultDays: DEFAULT_FILTER_DAYS,
  defaultTurns: DEFAULT_FILTER_TURNS,
  backgroundIndex: true,
  diskCache: true,
  chatCtrlF: true,
  /* Subagent sessions often outnumber the sessions a reader owns; excluding them by default
     keeps the bounded corpus on top-level conversations. The plugin-page switch opts back in. */
  includeSubagents: false,
  /* Archived sessions stay searchable by default, but DSH cannot open them. The client renders
     their results read-only; the plugin-page switch can leave them out of the corpus instead. */
  includeArchived: true,
})

function readOptionValue(value) {
  try {
    return value !== null && value !== undefined && typeof value.get === 'function' ? value.get() : value
  } catch (error) {
    return undefined
  }
}

/** Turn the row's config into bounded options; anything missing or malformed falls back. */
function resolveOptions(config) {
  const source = config !== null && typeof config === 'object' ? config : {}
  const days = Number(readOptionValue(source.defaultDays))
  const turns = Number(readOptionValue(source.defaultTurns))
  const bool = (value, fallback) => (typeof readOptionValue(value) === 'boolean' ? readOptionValue(value) : fallback)
  return {
    defaultDays: Number.isFinite(days) && days >= 0 ? Math.min(Math.floor(days), 365) : DEFAULT_OPTIONS.defaultDays,
    defaultTurns: Number.isFinite(turns) && turns >= 0 ? Math.min(Math.floor(turns), 5000) : DEFAULT_OPTIONS.defaultTurns,
    backgroundIndex: bool(source.backgroundIndex, DEFAULT_OPTIONS.backgroundIndex),
    diskCache: bool(source.diskCache, DEFAULT_OPTIONS.diskCache),
    chatCtrlF: bool(source.chatCtrlF, DEFAULT_OPTIONS.chatCtrlF),
    includeSubagents: bool(source.includeSubagents, DEFAULT_OPTIONS.includeSubagents),
    includeArchived: bool(source.includeArchived, DEFAULT_OPTIONS.includeArchived),
  }
}

/**
 * Whether a Session header names an agent-spawned child rather than a session the reader owns.
 *
 * `origin: 'subagent'` is the current marker; old logs only carry a non-zero delegation depth.
 * `parentSession` alone is not enough: forks/rewinds also name a parent and remain reader-facing.
 */
function isSubagentHeader(header) {
  if (header === null || header === undefined || typeof header !== 'object') return false
  if (header.origin === 'subagent') return true
  return (
    header.origin === undefined &&
    typeof header.parentSession === 'string' &&
    typeof header.delegationDepth === 'number' &&
    header.delegationDepth > 0
  )
}

/**
 * The workspace registry's registry-global archive set. Older DSH hosts have no such
 * service (or it cannot be read yet), so callers treat archived Sessions as ordinary
 * results until it becomes available.
 */
function archivedSessionIds(ctx) {
  const registry = ctx.get('workspaceRegistry')
  if (registry === undefined || registry === null) return null
  try {
    const ids = registry.archivedSessionIds
    if (!Array.isArray(ids)) return null
    return ids.filter((id) => typeof id === 'string')
  } catch {
    return null
  }
}

/** Stable cache component for the archive set; "unknown" is distinct from "none". */
function archivedKey(ids) {
  return ids === null ? 'unknown' : ids.join('\u0000')
}
/** Anchor budget: enough text to identify the message in the client's loaded window. */
const ANCHOR_CHARS = 80

/** Which fields each scope matches. */
const SCOPES = {
  all: { session: true, question: true, paragraph: true },
  'session-question': { session: true, question: true, paragraph: false },
  session: { session: true, question: false, paragraph: false },
  question: { session: false, question: true, paragraph: false },
  paragraph: { session: false, question: false, paragraph: true },
}

/** Tool-argument keys that name a file. `name` is deliberately absent: tools use it for labels. */
const PATH_KEYS = ['path', 'file_path', 'filePath', 'filepath', 'target', 'filename']
/** Display-name keys an attachment or a content block carries. */
const NAME_KEYS = ['title', 'name', 'filename', 'file_name', 'path']
/** One message contributes at most this many file names. */
const MAX_FILES = 6

export const inject = ['webServer', 'sessionQuery']

/**
 * Register the one route and keep the index in this plugin's own effect scope.
 * @param ctx - Host plugin context carrying the webserver and the session query service.
 */
export function apply(ctx, config) {
  const settings = resolveOptions(config)
  const index = createIndex(ctx, settings)
  const recent = createRecentStore()
  const filters = createFilterStore(settings)
  /** Identical search results, keyed by query/scope/filters/index version. */
  const responseCache = new Map()
  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: ROUTE_PATH,
        handler: (req, res) => handleRequest(ctx, index, recent, filters, responseCache, settings, req, res),
      }),
    'conversation-search: api route',
  )
  /* Keep the corpus warm for the whole process, not just once: the first check happens shortly
     after start-up, then a light timer lets `ensure()` rebuild when its TTL has passed. Searches
     share the same single-flight build, so an early search and the warm-up never duplicate work. */
  if (settings.backgroundIndex === true) ctx.effect(() => {
    let stopped = false
    const warm = (quiet) => {
      if (stopped) return
      index.ensure(false, quiet).catch((error) => {
        console.error('[conversation-search] background index refresh failed', error)
      })
    }
    /* The start-up build may surface its progress if a search page opens mid-build; every later
       background refresh is silent, so an open result page never flickers or blocks. */
    const initial = setTimeout(() => warm(false), STARTUP_WARM_DELAY_MS)
    const maintain = setInterval(() => warm(true), INDEX_MAINTAIN_INTERVAL_MS)
    if (typeof initial.unref === 'function') initial.unref()
    if (typeof maintain.unref === 'function') maintain.unref()
    return () => {
      stopped = true
      clearTimeout(initial)
      clearInterval(maintain)
    }
  }, 'conversation-search: warm and maintain the index')
}

// #region HTTP plumbing -------------------------------------------------------

/**
 * Serve one search request.
 * @param ctx - Host plugin context.
 * @param index - the corpus index.
 * @param recent - the recent-query store.
 * @param filters - the saved filter store.
 * @param responseCache - the TTL cache for identical searches.
 * @param req - the request face (async-iterable body).
 * @param res - the response face.
 */
async function handleRequest(ctx, index, recent, filters, responseCache, settings, req, res) {
  const connection = ctx.get('connection')
  if (connection !== undefined && typeof connection.requestRejection === 'function') {
    let rejection
    try {
      rejection = connection.requestRejection({ headers: req.headers })
    } catch (error) {
      rejection = 403
    }
    if (rejection !== undefined && rejection !== null) {
      sendJson(res, rejection, { ok: false, error: { code: 'forbidden', message: 'request rejected' } })
      return
    }
  }
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST')
    sendJson(res, 405, { ok: false, error: { code: 'method', message: 'POST only' } })
    return
  }

  let payload
  try {
    payload = await readJsonBody(req)
  } catch (error) {
    sendJson(res, 400, { ok: false, error: { code: 'bad-request', message: messageOf(error) } })
    return
  }

  const started = Date.now()
  try {
    if (payload.action === 'status') {
      /* Non-blocking on purpose: the page polls this while the first build runs, so it must answer
         with the live progress instead of waiting for `ensure()` to finish. */
      const snapshot = index.peek()
      sendJson(res, 200, {
        ok: true,
        value: {
          sessions: snapshot.sessions,
          builtAt: snapshot.builtAt,
          buildMs: snapshot.buildMs,
          progress: snapshot.progress,
          coverage: snapshot.coverage,
        },
      })
      return
    }
    if (payload.action === 'warm') {
      /* Mounting the page only needs a cold build. Warm refreshes belong to the maintainer
         (and an explicit refresh): doing one on every page entry makes returning from a jump
         look like the search itself is slow when the large corpus is being scanned. */
      if (payload.refresh === true) await index.ensure(true)
      else if (index.peek().sessions === 0) await index.ensure(false)
      const snapshot = index.peek()
      sendJson(res, 200, {
        ok: true,
        value: {
          sessions: snapshot.sessions,
          builtAt: snapshot.builtAt,
          buildMs: snapshot.buildMs,
          progress: snapshot.progress,
          coverage: snapshot.coverage,
        },
      })
      return
    }
    if (payload.action === 'options') {
      sendJson(res, 200, { ok: true, value: { options: settings } })
      return
    }
    if (payload.action === 'save-options') {
      const candidate = payload.options !== null && typeof payload.options === 'object' ? payload.options : {}
      const next = resolveOptions({ ...settings, ...candidate })
      const editor = ctx.get('configEditor')
      const entry = ctx.fiber !== undefined && ctx.fiber !== null ? ctx.fiber.entry : undefined
      if (editor === undefined || editor === null || typeof editor.edit !== 'function' || entry === undefined) {
        sendJson(res, 409, { ok: false, error: { code: 'config-unavailable', message: 'this Host cannot save plugin configuration' } })
        return
      }
      try {
        await editor.edit(entry, (current) => ({ ...(current !== null && typeof current === 'object' ? current : {}), ...next }))
        sendJson(res, 200, { ok: true, value: { options: next } })
      } catch (error) {
        sendJson(res, 400, { ok: false, error: { code: 'config-rejected', message: messageOf(error) } })
      }
      return
    }
    if (payload.action === 'recent') {
      sendJson(res, 200, { ok: true, value: { recent: await recent.read() } })
      return
    }
    if (payload.action === 'clear-recent') {
      sendJson(res, 200, { ok: true, value: { recent: await recent.clear() } })
      return
    }
    if (payload.action === 'filters') {
      const saved = payload.filters === undefined ? await filters.read() : await filters.write(payload.filters)
      sendJson(res, 200, { ok: true, value: { filters: saved } })
      return
    }
    const query = typeof payload.query === 'string' ? payload.query : ''
    const scope = typeof payload.scope === 'string' && SCOPES[payload.scope] !== undefined ? payload.scope : 'all'
    const active = normalizeFilters(payload.filters, settings)
    if (query.trim() === '') {
      const value = emptyResult(query, scope, started)
      value.recent = await recent.read()
      value.filters = active
      sendJson(res, 200, { ok: true, value })
      return
    }
    const paragraphCap =
      typeof payload.paragraphCap === 'number' && Number.isFinite(payload.paragraphCap)
        ? Math.min(50, Math.max(1, Math.floor(payload.paragraphCap)))
        : MAX_RESULT_PARAGRAPHS
    /* The in-conversation panel searches one Session through the same corpus, so it never has to
       page the Host's UI history (whose changes.summary route can be unavailable). */
    const onlySession = typeof payload.sessionId === 'string' && payload.sessionId !== '' ? payload.sessionId : ''
    const refreshCorpus = payload.refresh === true
    const archiveIds = archivedSessionIds(ctx)
    const archiveSet = archiveIds === null ? null : new Set(archiveIds)
    const includeArchived = settings.includeArchived !== false
    const archiveKey = `${includeArchived ? 'include' : 'exclude'}:${archivedKey(archiveIds)}`
    const stableKey = `${query}\u0000${scope}\u0000${active.since}\u0000${active.until}\u0000${active.turns}\u0000${paragraphCap}\u0000${onlySession}\u0000${archiveKey}`
    if (!refreshCorpus) {
      let staleEntry = null
      for (const candidate of responseCache.values()) {
        if (
          candidate.stableKey === stableKey &&
          candidate.full !== undefined &&
          Date.now() - candidate.at < STALE_RESPONSE_TTL_MS &&
          (staleEntry === null || candidate.at > staleEntry.at)
        ) {
          staleEntry = candidate
        }
      }
      if (staleEntry !== null) {
        const prior = staleEntry.full
        /* This is the "search again after coming back" path. It must not wait for a slow
           index refresh: answer from the last result, refresh in the background. */
        const value = {
          ...prior,
          query,
          scope,
          stats: {
            ...prior.stats,
            tookMs: Date.now() - started,
            cached: true,
            buildMs: index.buildMs(),
            indexAgeMs: Date.now() - index.builtAt(),
            cacheHits: index.cache().hits,
            cacheCandidates: index.cache().candidates,
            coverage: index.coverage(),
          },
        }
        if (index.isBuilding()) {
          /* No await before responding: a background build can hold the loop next. */
          value.filters = active
          sendJson(res, 200, { ok: true, value })
          recent.remember(query).catch(() => {})
          filters.write(active).catch(() => {})
          return
        }
        /* Send first. Persisting history/filters is a convenience, and a rebuild that starts
           while these promises are pending must not keep the answer from the page. */
        const immediateRecent = recent.preview(query)
        if (immediateRecent !== null) value.recent = immediateRecent
        value.filters = active
        sendJson(res, 200, { ok: true, value })
        await recent.remember(query)
        await filters.write(active)
        return
      }
    }
    const currentCorpus = index.peek().sessions > 0 ? index.current() : null
    let corpus
    if (currentCorpus !== null && !refreshCorpus) {
      /* Answer with the corpus already in memory. Automatic refresh belongs to the single
         maintainer; a search never waits for or starts a rebuild of its own. */
      corpus = currentCorpus
    } else {
      corpus = await index.ensure(refreshCorpus)
    }
    /* An identical search inside the TTL reuses the folded result; the index version keys it. */
    const cacheKey = `${index.buildId()}|${query}|${scope}|${active.since}|${active.until}|${active.turns}|${paragraphCap}|${onlySession}|${archiveKey}`
    const cached = responseCache.get(cacheKey)
    const fresh = cached === undefined || Date.now() - cached.at >= RESPONSE_TTL_MS
    if (fresh) {
      const computed = searchCorpus(corpus, query, scope, started, active, paragraphCap, onlySession, archiveSet, includeArchived)
      responseCache.set(cacheKey, { at: Date.now(), value: computed, stableKey })
      if (responseCache.size > MAX_RESPONSE_CACHE) {
        const oldest = responseCache.keys().next().value
        if (oldest !== undefined) responseCache.delete(oldest)
      }
    }
    const base = fresh ? responseCache.get(cacheKey).value : cached.value
    const value = {
      query,
      scope,
      sessions: base.sessions,
      stats: {
        ...base.stats,
        tookMs: Date.now() - started,
        cached: !fresh,
        /* Index timing travels with every reply, cached or not: that is the number to optimise. */
        buildMs: index.buildMs(),
        indexAgeMs: Date.now() - index.builtAt(),
        /* Diagnostic: how many persisted Sessions came from the on-disk cache in the last build. */
        cacheHits: index.cache().hits,
        cacheCandidates: index.cache().candidates,
        /* What the bounded corpus actually covered, so the page can say when results are partial. */
        coverage: index.coverage(),
      },
    }
    /* Recorded only after the search succeeded, so a failed request never enters history. A build
       in flight can starve the loop for seconds, so in that case send the answer without any
       await first and let history/filter persistence follow. */
    if (index.isBuilding()) {
      value.filters = active
      const stored = responseCache.get(cacheKey)
      if (stored !== undefined) stored.full = value
      sendJson(res, 200, { ok: true, value })
      recent.remember(query).catch(() => {})
      filters.write(active).catch(() => {})
      return
    }
    /* Send first. A rebuild that starts while history/filter writes are pending must not keep
       the answer from the page; the client handles an omitted `recent` by recording this query
       in its own list. Remember the full reply before persistence so the stale path can reuse it. */
    const immediateRecent = recent.preview(query)
    if (immediateRecent !== null) value.recent = immediateRecent
    value.filters = active
    const stored = responseCache.get(cacheKey)
    if (stored !== undefined) stored.full = value
    sendJson(res, 200, { ok: true, value })
    try {
      await recent.remember(query)
      await filters.write(active)
    } catch {}
  } catch (error) {
    ctx.logger?.warn?.(`conversation-search: ${messageOf(error)}`)
    sendJson(res, 500, { ok: false, error: { code: 'search-failed', message: messageOf(error) } })
  }
}

/** Write one JSON envelope. */
function sendJson(res, status, body) {
  const text = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(text)
}

/** Read the bounded JSON request body. */
async function readJsonBody(req) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const buffer = Buffer.from(chunk)
    total += buffer.length
    if (total > MAX_BODY_BYTES) throw new Error('request body too large')
    chunks.push(buffer)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') return {}
  try {
    const parsed = JSON.parse(text)
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch (error) {
    throw new Error('request body is not valid JSON')
  }
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

// #endregion

// #region Recent queries ------------------------------------------------------

/** The directory this plugin keeps its small state files in. */
function dataDir() {
  const profile = process.env.DSH_PROFILE_DIR
  if (typeof profile === 'string' && profile !== '') return path.join(profile, 'plugin-data', 'conversation-search')
  return path.join(os.homedir(), '.dsh', 'conversation-search')
}

/** The file this plugin's search history lives in. */
function recentPath() {
  return path.join(dataDir(), RECENT_FILE)
}

/* ---- Index cache (P2) -------------------------------------------------- */

/** Cache format version: a mismatch drops the file instead of trusting old shapes. */
const CACHE_SCHEMA = 1

/** Where DSH keeps the persisted Session logs (the only cheap revision source we have). */
const SESSIONS_ROOT = path.join(os.homedir(), '.dsh', 'sessions')

function indexDir() {
  return path.join(dataDir(), 'index', 'v' + CACHE_SCHEMA)
}

function indexFilePath(id) {
  return path.join(indexDir(), id + '.json')
}

/**
 * Map every Session to the size/mtime of its log file.
 *
 * The log layout is a DSH internal detail: when nothing matches, the map stays empty and the
 * caller simply rebuilds from `readSession()` — the cache is an optimisation, never a requirement.
 */
async function scanSessionFiles() {
  const map = new Map()
  let buckets = []
  try {
    buckets = await fsPromises.readdir(SESSIONS_ROOT, { withFileTypes: true })
  } catch (error) {
    return map
  }
  for (const bucket of buckets) {
    if (!bucket.isDirectory()) continue
    const bucketPath = path.join(SESSIONS_ROOT, bucket.name)
    let sessions = []
    try {
      sessions = await fsPromises.readdir(bucketPath, { withFileTypes: true })
    } catch (error) {
      continue
    }
    for (const session of sessions) {
      if (!session.isDirectory()) continue
      const sessionPath = path.join(bucketPath, session.name)
      let files = []
      try {
        files = await fsPromises.readdir(sessionPath, { withFileTypes: true })
      } catch (error) {
        continue
      }
      const log = files.find((file) => file.isFile() && file.name.startsWith('session'))
      if (log === undefined) continue
      try {
        const stat = await fsPromises.stat(path.join(sessionPath, log.name))
        /* The log's own `id` carries the `session-` prefix and equals `header.id`; the directory
           name is that same string, so key by it. */
        map.set(session.name, { size: stat.size, mtimeMs: Math.round(stat.mtimeMs) })
      } catch (error) {
        /* A file removed between readdir and stat just has no signature. */
      }
    }
  }
  return map
}

async function readCachedEntry(id, signature) {
  try {
    const parsed = JSON.parse(await fsPromises.readFile(indexFilePath(id), 'utf8'))
    if (parsed === null || typeof parsed !== 'object' || parsed.schema !== CACHE_SCHEMA || parsed.id !== id) return null
    const known = parsed.signature
    if (known === null || typeof known !== 'object') return null
    if (known.size !== signature.size || known.mtimeMs !== signature.mtimeMs) return null
    return parsed.entry !== null && typeof parsed.entry === 'object' ? parsed.entry : null
  } catch (error) {
    return null
  }
}

async function writeCachedEntry(id, signature, entry) {
  const target = indexFilePath(id)
  const temporary = `${target}.${process.pid}.tmp`
  try {
    await fsPromises.mkdir(indexDir(), { recursive: true })
    await fsPromises.writeFile(temporary, JSON.stringify({ schema: CACHE_SCHEMA, id, signature, entry }), 'utf8')
    await fsPromises.rename(temporary, target)
    return true
  } catch (error) {
    return false
  }
}

async function pruneCache(live) {
  let files = []
  try {
    files = await fsPromises.readdir(indexDir())
  } catch (error) {
    return
  }
  for (const name of files) {
    if (!name.endsWith('.json')) continue
    const id = name.slice(0, -'.json'.length)
    if (live.has(id)) continue
    try {
      await fsPromises.unlink(path.join(indexDir(), name))
    } catch (error) {
      /* A cache file that cannot be removed is harmless; the next build overwrites it. */
    }
  }
}

/** Monotonic build counter: a rebuilt index always gets a bigger id than the one it replaces. */
async function readBuildId() {
  try {
    const parsed = JSON.parse(await fsPromises.readFile(path.join(dataDir(), 'index', 'meta.json'), 'utf8'))
    return typeof parsed.buildId === 'number' && Number.isFinite(parsed.buildId) ? parsed.buildId : 0
  } catch (error) {
    return 0
  }
}

async function writeBuildId(buildId, sessions, chars, counts) {
  const target = path.join(dataDir(), 'index', 'meta.json')
  const temporary = `${target}.${process.pid}.tmp`
  try {
    await fsPromises.mkdir(path.dirname(target), { recursive: true })
    await fsPromises.writeFile(temporary, JSON.stringify({ schema: CACHE_SCHEMA, buildId, sessions, chars, counts }), 'utf8')
    await fsPromises.rename(temporary, target)
  } catch (error) {
    /* A missing counter only costs one cache miss after a restart. */
  }
}

/**
 * One lazily loaded, write-through list of recent queries.
 *
 * The file is a cache of what the reader typed: an unreadable or read-only location degrades
 * to in-memory history instead of failing a search.
 */
function createRecentStore() {
  let loaded = null
  let loading = null
  let writing = Promise.resolve()

  async function read() {
    if (loaded !== null) return loaded
    if (loading !== null) return loading
    loading = (async () => {
      try {
        const text = await fsPromises.readFile(recentPath(), 'utf8')
        const parsed = JSON.parse(text)
        loaded = Array.isArray(parsed)
          ? parsed.filter((item) => typeof item === 'string' && item.trim() !== '').slice(0, MAX_RECENT)
          : []
      } catch (error) {
        loaded = []
      }
      loading = null
      return loaded
    })()
    return loading
  }

  /** Queue one atomic write after the previous one; history failures never fail a search. */
  async function persist(list) {
    const target = recentPath()
    writing = writing.then(async () => {
      try {
        await fsPromises.mkdir(path.dirname(target), { recursive: true })
        const temporary = `${target}.${process.pid}.tmp`
        await fsPromises.writeFile(temporary, JSON.stringify(list, null, 2), 'utf8')
        await fsPromises.rename(temporary, target)
      } catch (error) {
        /* History is a convenience: a read-only home must not fail a search. */
      }
    })
    await writing
  }

  /* What `remember` will return, without waiting for the history write. */
  function preview(query) {
    if (loaded === null) return null
    const trimmed = query.trim()
    if (trimmed === '') return loaded.slice()
    return [trimmed, ...loaded.filter((item) => item !== trimmed)].slice(0, MAX_RECENT)
  }

  async function remember(query) {
    const trimmed = query.trim()
    if (trimmed === '') return read()
    const list = await read()
    const next = [trimmed, ...list.filter((item) => item !== trimmed)].slice(0, MAX_RECENT)
    loaded = next
    /* The response is the promise that the history is on disk, so wait for this write. */
    await persist(next)
    return next
  }

  async function clear() {
    loaded = []
    await persist([])
    return loaded
  }

  return { read, preview, remember, clear }
}

// #endregion

// #region Filters -------------------------------------------------------------

/** One local calendar date as `YYYY-MM-DD`. */
function localDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * The default window: the last two weeks, the last thirty turns of each Session.
 *
 * `rolling` marks a window that was never customised: it follows "today" instead of freezing the
 * day it was saved, so opening the plugin tomorrow still includes tomorrow's sessions.
 */
function defaultFilters(days = DEFAULT_FILTER_DAYS, turns = DEFAULT_FILTER_TURNS) {
  const now = new Date()
  if (!(days > 0)) {
    return { mode: 'all', days: DEFAULT_FILTER_DAYS, since: '', until: '', turns, rolling: false, savedOn: '' }
  }
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))
  return {
    mode: 'relative',
    days,
    since: localDate(start),
    until: localDate(now),
    turns,
    rolling: true,
    savedOn: localDate(now),
  }
}

function parseDay(value) {
  const parts = dateString(value).split('-').map(Number)
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return null
  const date = new Date(parts[0], parts[1] - 1, parts[2])
  return Number.isNaN(date.getTime()) ? null : date
}

function daysBetween(from, to) {
  const start = parseDay(from)
  const end = parseDay(to)
  if (start === null || end === null) return 0
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

function shiftDay(value, days) {
  const date = parseDay(value)
  if (date === null) return value
  return localDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days))
}

/**
 * Move an untouched default window up to today.
 *
 * Only windows still marked `rolling` move: a range the reader picked by hand stays exactly where
 * it was put, which is what makes "last 14 days" usable without silently rewriting custom filters.
 */
function rollFilters(filters) {
  if (filters.rolling !== true) return filters
  const today = localDate(new Date())
  if (filters.savedOn === '' || filters.savedOn >= today) return { ...filters, savedOn: filters.savedOn === '' ? today : filters.savedOn }
  const delta = daysBetween(filters.savedOn, today)
  if (delta <= 0) return { ...filters, savedOn: today }
  return {
    since: filters.since === '' ? '' : shiftDay(filters.since, delta),
    until: filters.until === '' ? '' : shiftDay(filters.until, delta),
    turns: filters.turns,
    rolling: true,
    savedOn: today,
  }
}

function dateString(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''
}

/** Zero means "no turn limit"; anything else is a positive, bounded count. */
function turnCount(value) {
  const count = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(count) || count <= 0) return 0
  return Math.min(Math.floor(count), 5000)
}

/**
 * Clamp one filter request from the client.
 *
 * The window is stored as an INTENT (`relative` days / `all` / `custom` dates): a relative window is
 * recomputed from today on every request, so "last 14 days" cannot silently freeze on the day it
 * was saved. Older clients/files only carry `since`/`until`, which are still accepted.
 */
function normalizeFilters(input, base = DEFAULT_OPTIONS) {
  if (input === undefined || input === null || typeof input !== 'object') {
    return defaultFilters(base.defaultDays, base.defaultTurns)
  }
  const turns = turnCount(input.turns === undefined ? base.defaultTurns : input.turns)
  const today = localDate(new Date())
  const rawDays = typeof input.days === 'number' ? input.days : Number(input.days)
  const days = Number.isFinite(rawDays) && rawDays > 0 ? Math.min(Math.floor(rawDays), 365) : base.defaultDays || DEFAULT_FILTER_DAYS
  const declared = input.mode === 'relative' || input.mode === 'custom' || input.mode === 'all' ? input.mode : ''
  let since = dateString(input.since)
  let until = dateString(input.until)
  if (since !== '' && until !== '' && since > until) {
    const swap = since
    since = until
    until = swap
  }
  let mode = declared
  if (mode === '') {
    /* Legacy records: rolling meant "relative default"; empty bounds meant "all"; otherwise custom. */
    if (input.rolling === true) mode = 'relative'
    else if (since === '' || until === '') mode = 'all'
    else mode = 'custom'
  }
  if (mode === 'relative') {
    const start = new Date()
    start.setDate(start.getDate() - (days - 1))
    return {
      mode,
      days,
      since: localDate(start),
      until: today,
      turns,
      rolling: true,
      savedOn: today,
    }
  }
  if (mode === 'all') {
    return { mode, days, since: '', until: '', turns, rolling: false, savedOn: '' }
  }
  return { mode: 'custom', days, since, until, turns, rolling: false, savedOn: '' }
}

function dayStartMs(value) {
  if (value === '') return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day, 0, 0, 0, 0)
  return Number.isNaN(date.getTime()) ? null : date.getTime()
}

function dayEndMs(value) {
  if (value === '') return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day, 23, 59, 59, 999)
  return Number.isNaN(date.getTime()) ? null : date.getTime()
}

/** Whether one Turn's time falls inside the filter's date window. */
function inWindow(time, since, until) {
  if (since === null && until === null) return true
  if (typeof time !== 'number' || time <= 0) return false
  if (since !== null && time < since) return false
  if (until !== null && time > until) return false
  return true
}

/** The saved filter window, written through so the next launch starts from it. */
function createFilterStore(settings = DEFAULT_OPTIONS) {
  let loaded = null
  let loading = null
  let writing = Promise.resolve()
  let lastWritten = ''

  async function read() {
    if (loaded !== null) return loaded
    if (loading !== null) return loading
    loading = (async () => {
      try {
        const text = await fsPromises.readFile(path.join(dataDir(), FILTER_FILE), 'utf8')
        loaded = normalizeFilters(JSON.parse(text), settings)
      } catch (error) {
        loaded = defaultFilters(settings.defaultDays, settings.defaultTurns)
      }
      loading = null
      return loaded
    })()
    return loading
  }

  async function write(input) {
    const next = normalizeFilters(input, settings)
    const key = JSON.stringify(next)
    loaded = next
    if (key === lastWritten) return next
    lastWritten = key
    const target = path.join(dataDir(), FILTER_FILE)
    writing = writing.then(async () => {
      try {
        await fsPromises.mkdir(path.dirname(target), { recursive: true })
        const temporary = `${target}.${process.pid}.tmp`
        await fsPromises.writeFile(temporary, JSON.stringify(next, null, 2), 'utf8')
        await fsPromises.rename(temporary, target)
      } catch (error) {
        /* Filters are a preference: a read-only home must not fail a search. */
      }
    })
    await writing
    return next
  }

  return { read, write }
}

// #endregion

// #region Corpus index --------------------------------------------------------

/**
 * Create the lazily built, TTL-refreshed corpus index.
 *
 * A live Session is re-parsed only when its event count moved; a stored one is re-read on
 * each rebuild, because the persistence layer exposes no cheap revision here. Rebuilds are
 * serialized, so two searches arriving together do one pass.
 */
export function createIndex(ctx, settings = DEFAULT_OPTIONS) {
  const persistentCache = settings.diskCache !== false
  const cache = new Map()
  /* Stored logs have no cheap revision, so their parsed entry is reused for a bounded while. */
  const stored = new Map()
  let builtAt = 0
  let buildMs = 0
  let building = null
  /* Archive set the current corpus was built against; only needed while archived results are excluded. */
  let builtArchiveKey = null
  /* Fingerprint from the previous maintainer check; used to tell "still streaming" from
     "the event count has settled" without rebuilding a large live Session every 15 seconds. */
  let lastLiveFingerprint = null
  /* Monotonic across restarts, so a rebuilt corpus can never reuse an older response cache key. */
  let buildId = 0
  /* `listSessions()` can hold the host event loop for several seconds after a session is
     opened/loaded. Periodic maintenance reuses the last listing; opening a live session still
     adds it through the live list below. Only the initial build and an explicit refresh
     ("刷新索引", force=true) enumerate persisted sessions again. */
  let cachedRecords = null
  /* Diagnostic counters for the last build: how many persisted Sessions had a usable cache entry. */
  let cacheHits = 0
  let cacheCandidates = 0
  /* Session counts for the first build, so the page can show a real progress bar instead of a
     spinner. `done` counts records handed to a batch, not records that parsed successfully. */
  let progress = { active: false, done: 0, total: 0 }
  /* What the last build covered. The page compares indexed with eligible to say when the bounded
     corpus is not the whole eligible history, instead of letting old Sessions disappear silently. */
  let coverage = {
    indexedSessions: 0,
    eligibleSessions: 0,
    excludedSubagents: 0,
    excludedArchived: 0,
    sessionLimit: MAX_SESSIONS,
    charsUsed: 0,
    charBudget: MAX_TOTAL_CHARS,
    sessionLimitHit: false,
    charLimitHit: false,
    incomplete: false,
  }

  async function rebuild(force, quiet) {
    const buildStarted = Date.now()
    const query = ctx.get('sessionQuery')
    if (query === undefined) throw new Error('sessionQuery is unavailable')
    const liveSessions = ctx.get('sessions')
    const records =
      force === true || cachedRecords === null ? await query.listSessions() : cachedRecords.slice()
    /* A conversation that just started may not be on disk yet, so `listSessions()` misses it while
       its events are already live. Add those sessions so searching during a fresh chat works. */
    const liveList =
      liveSessions !== undefined && liveSessions !== null && typeof liveSessions.list === 'function' ? liveSessions.list() : []
    const knownIds = new Set(records.map((record) => record.header.id))
    for (const session of liveList) {
      if (knownIds.has(session.id)) continue
      if (typeof session.snapshotEvents !== 'function') continue
      /* A live-only Session carries its real header; keep origin so the subagent policy can see it. */
      const liveHeader =
        session.header !== null && session.header !== undefined && typeof session.header === 'object'
          ? session.header
          : { id: session.id, createdAt: 0, cwd: '' }
      records.push({ header: liveHeader.id === session.id ? liveHeader : { ...liveHeader, id: session.id } })
      knownIds.add(session.id)
    }
    cachedRecords = records
    const includeSubagents = settings.includeSubagents === true
    const includeArchived = settings.includeArchived !== false
    const archiveIds = archivedSessionIds(ctx)
    const archiveSet = archiveIds === null ? null : new Set(archiveIds)
    let eligibleRecords = includeSubagents
      ? records
      : records.filter((record) => !isSubagentHeader(record.header))
    const excludedSubagents = records.length - eligibleRecords.length
    let excludedArchived = 0
    if (!includeArchived && archiveSet !== null) {
      const beforeArchiveFilter = eligibleRecords.length
      eligibleRecords = eligibleRecords.filter((record) => !archiveSet.has(record.header.id))
      excludedArchived = beforeArchiveFilter - eligibleRecords.length
    }
    /* Background refreshes must be invisible: they keep the surface counters current but never
       turn on the "building" progress the page polls for. */
    if (quiet !== true) progress = { active: true, done: 0, total: Math.min(eligibleRecords.length, MAX_SESSIONS) }
    const next = new Map()
    let budget = MAX_TOTAL_CHARS
    if (force) stored.clear()
    /* Cheap revision source for persisted Sessions; also the in-memory reuse key even when
       disk caching is switched off. */
    const diskSignatures = await scanSessionFiles()
    const pendingWrites = []
    cacheHits = 0
    cacheCandidates = 0
    let liveCount = 0
    let storedCount = 0

    for (let offset = 0; offset < eligibleRecords.length && offset < MAX_SESSIONS && budget > 0; offset += 8) {
      const batch = eligibleRecords.slice(offset, offset + 8)
      const parsed = await Promise.all(
        batch.map(async (record) => {
          const id = record.header.id
          try {
            const live = liveSessions === undefined ? undefined : liveSessions.get(id)
            const isLive = live !== undefined
            /* `seq` is a cheap length read; only materialise a live Session's events when it
               actually needs to be parsed. */
            const liveLength = isLive
              ? typeof live.seq === 'number'
                ? live.seq
                : typeof live.snapshotEvents === 'function'
                  ? live.snapshotEvents().length
                  : undefined
              : undefined
            if (isLive) liveCount += 1
            else storedCount += 1
            const diskSignature =
              !isLive
                ? diskSignatures.get(id) ||
                  diskSignatures.get('session-' + id) ||
                  diskSignatures.get(id.replace(/^session-/, ''))
                : undefined
            /* The query service only gives live Sessions a cheap revision. A stored log's file
               size/mtime is cheap and dependable; folding it into the entry signature lets the
               15s maintainer pass reuse all unchanged Sessions instead of re-reading the
               entire 100+ MB corpus. Without a usable signature it falls back to the old read. */
            const signature =
              !isLive
                ? diskSignature === undefined
                  ? 'stored'
                  : `stored:${diskSignature.size}:${diskSignature.mtimeMs}`
                : liveLength === undefined
                  ? 'live'
                  : `live:${liveLength}`
            const hit = cache.get(id)
            if (hit !== undefined && hit.signature === signature) return hit
            const kept = stored.get(id)
            if (!isLive && kept !== undefined && Date.now() - kept.at < STORED_REUSE_MS) {
              return kept.entry
            }
            if (persistentCache && diskSignature !== undefined && !force) {
              cacheCandidates += 1
              const cachedEntry = await readCachedEntry(id, diskSignature)
              if (cachedEntry !== null) {
                cacheHits += 1
                /* v1 cache files wrote the generic "stored" signature. Normalise it after the
                   file-size/mtime check so the next in-memory pass can reuse this entry. */
                cachedEntry.signature = signature
                return cachedEntry
              }
            }
            let observation = null
            let log
            if (isLive) {
              if (typeof live.readEvents === 'function') {
                try {
                  log = await live.readEvents()
                } catch {
                  log = undefined
                }
              }
              if (log === undefined && typeof live.snapshotEvents === 'function') log = live.snapshotEvents()
            } else if (typeof query.observeSession === 'function') {
              try {
                observation = await query.observeSession(id, { projectionMode: 'none' })
                if (observation !== null && observation !== undefined && Array.isArray(observation.events)) {
                  log = observation.events
                }
              } catch {
                observation = null
              }
            }
            if (log === undefined) {
              if (observation !== null) {
                if (typeof observation.dispose === 'function') observation.dispose()
                else if (typeof observation[Symbol.dispose] === 'function') observation[Symbol.dispose]()
              }
              observation = null
              log = (await query.readSession(id)).events
            }
            let entry
            try {
              entry = await parseSession(id, record.header, log, signature, isLive ? hit : undefined)
            } finally {
              if (observation !== null) {
                if (typeof observation.dispose === 'function') observation.dispose()
                else if (typeof observation[Symbol.dispose] === 'function') observation[Symbol.dispose]()
              }
            }
            if (!isLive) {
              stored.set(id, { entry, at: Date.now() })
              if (persistentCache && diskSignature !== undefined) pendingWrites.push({ id, diskSignature, entry })
            }
            return entry
          } catch (error) {
            return undefined
          } finally {
            /* Count each Session as it finishes, not each batch of 8: the page polls this. */
            if (quiet !== true) progress.done += 1
          }
        }),
      )
      for (const entry of parsed) {
        if (entry === undefined) continue
        next.set(entry.id, entry)
        budget -= entry.chars
      }
    }

    for (const item of pendingWrites) await writeCachedEntry(item.id, item.diskSignature, item.entry)
    if (persistentCache && diskSignatures.size > 0) await pruneCache(next)

    const eligibleSessions = eligibleRecords.length
    const sessionCap = Math.min(eligibleSessions, MAX_SESSIONS)
    let charsUsed = 0
    for (const entry of next.values()) charsUsed += entry.chars
    const sessionLimitHit = eligibleSessions > MAX_SESSIONS
    /* The loop stopped on its character budget before filling every Session it could have read. */
    const charLimitHit = budget <= 0 && next.size < sessionCap
    coverage = {
      indexedSessions: next.size,
      eligibleSessions,
      excludedSubagents,
      excludedArchived,
      sessionLimit: MAX_SESSIONS,
      charsUsed,
      charBudget: MAX_TOTAL_CHARS,
      sessionLimitHit,
      charLimitHit,
      incomplete: next.size < eligibleSessions,
    }

    if (quiet !== true) progress = { active: false, done: progress.total, total: progress.total }
    cache.clear()
    for (const [id, entry] of next) cache.set(id, entry)
    builtAt = Date.now()
    builtArchiveKey = archivedKey(archiveIds)
    buildMs = builtAt - buildStarted
    buildId = persistentCache ? (await readBuildId()) + 1 : buildId + 1
    if (persistentCache) {
      await writeBuildId(buildId, cache.size, charsUsed, {
        live: liveCount,
        stored: storedCount,
        hits: cacheHits,
        candidates: cacheCandidates,
        disk: diskSignatures.size,
        root: SESSIONS_ROOT,
        excludedSubagents: coverage.excludedSubagents,
        excludedArchived: coverage.excludedArchived,
        eligible: coverage.eligibleSessions,
        incomplete: coverage.incomplete,
        buildMs,
      })
    }
    return cache
  }

  return {
    async ensure(force, quiet) {
      /* A build already knows about live changes and will refresh its own fingerprint when it
         finishes, so do not repeat the live check while one is running. */
      if (building !== null) return building
      const now = Date.now()
      const age = now - builtAt
      const includeArchived = settings.includeArchived !== false
      const archiveChanged =
        builtAt > 0 &&
        !includeArchived &&
        builtArchiveKey !== archivedKey(archivedSessionIds(ctx))
      if (!force && cache.size > 0 && !archiveChanged) {
        if (age < INDEX_MIN_AGE_MS) return cache
        const live = liveChanged(ctx, cache, settings.includeSubagents === true, includeArchived)
        if (live === null) {
          if (age < INDEX_TTL_MS) return cache
        } else if (!live.missing) {
          /* A streaming Session can change several times a second. Rebuilding its whole log
             on every check turned a 15s pass into a near-continuous CPU loop. Defer while its
             event count still differs from the previous check; rebuild once it settles. */
          if (live.moved) {
            if (live.fingerprint !== lastLiveFingerprint) {
              lastLiveFingerprint = live.fingerprint
              return cache
            }
          } else {
            lastLiveFingerprint = live.fingerprint
            if (age < INDEX_TTL_MS) return cache
          }
        }
      }
      building = rebuild(force, quiet).finally(() => {
        building = null
        const live = liveChanged(ctx, cache, settings.includeSubagents === true, includeArchived)
        lastLiveFingerprint = live === null ? null : live.fingerprint
      })
      return building
    },
    builtAt: () => builtAt,
    buildMs: () => buildMs,
    buildId: () => buildId,
    isBuilding: () => building !== null,
    current: () => cache,
    cache: () => ({ hits: cacheHits, candidates: cacheCandidates }),
    progress: () => progress,
    coverage: () => coverage,
    /** Read the current corpus state without triggering a build. */
    peek: () => ({ sessions: cache.size, builtAt, buildMs, buildId, progress, coverage }),
  }
}

/**
 * Whether a live Session grew since the cached parse (`moved`), or a new live Session is not
 * in the corpus yet (`missing`). Streaming changes are intentionally deferred by `ensure()`.
 */
function liveChanged(ctx, cache, includeSubagents, includeArchived = true) {
  const sessions = ctx.get('sessions')
  if (sessions === undefined || typeof sessions.list !== 'function') return null
  const archived = includeArchived === false ? new Set(archivedSessionIds(ctx) || []) : null
  let moved = false
  let missing = false
  const parts = []
  for (const session of sessions.list()) {
    /* Excluded subagents are never in the cache; counting them as "moved" would rebuild forever. */
    if (includeSubagents !== true && isSubagentHeader(session.header)) continue
    /* Same for excluded archived Sessions: they must not keep the maintainer rebuilding. */
    if (archived !== null && archived.has(session.id)) continue
    const entry = cache.get(session.id)
    if (entry === undefined) missing = true
    /* `seq` is the log length without materialising the event array; this check runs every 15s. */
    const count =
      typeof session.seq === 'number'
        ? session.seq
        : typeof session.snapshotEvents === 'function'
          ? session.snapshotEvents().length
          : undefined
    if (count === undefined) continue
    parts.push(`${session.id}:${count}`)
    if (entry === undefined) continue
    if (entry.signature !== `live:${count}`) moved = true
  }
  return { moved, missing, fingerprint: parts.join('|') }
}

/**
 * Fold one Session log into the tree the page renders.
 *
 * DSH numbers Turns itself: `turn/start` carries `data.turn` and every `assistant/message`
 * repeats it. A Turn is one row here, so the page shows the same 「第 N 轮」 the in-conversation
 * panel reads from a Chat node's `location.turn.turn`. One Turn can hold several
 * `user/message` events (a steering message); their texts stay as parts of that one question.
 * Logs that predate Turn boundaries fall back to one question per user message, numbered in
 * order — the behaviour older releases had.
 */
async function parseSession(id, header, events, signature, previous) {
  const limit = Math.min(events.length, MAX_EVENTS_PER_SESSION)
  const previousState =
    previous !== null && previous !== undefined && typeof previous.signature === 'string' && previous.signature.startsWith('live:')
      ? previous[SESSION_PARSE_STATE]
      : undefined
  let state = null
  if (
    previousState !== undefined &&
    previousState.processed <= limit &&
    events.length >= previousState.processed &&
    (previousState.hasTurnBoundary || !hasTurnStartBetween(events, previousState.processed, limit))
  ) {
    /* Only the newly appended events need folding: Turn/paragraph identity is stable, so the
       questions array can continue to be mutated. This is what keeps a streaming live Session
       from re-parsing tens of thousands of old events every maintainer tick. */
    state = previousState
  }
  if (state === null) {
    state = {
      title: '',
      chars: 0,
      questions: [],
      byTurn: new Map(),
      hasTurnBoundary: events.some(
        (event) => event !== null && typeof event === 'object' && event.type === 'turn/start',
      ),
      currentTurn: null,
      current: null,
      ordinal: 0,
      processed: 0,
    }
  }

  /** The one question row of a Turn (created on first sight, keyed by its real number). */
  const questionFor = (turn) => {
    const known = state.byTurn.get(turn)
    if (known !== undefined) return known
    const question = { turn, seq: 0, time: 0, parts: [], paragraphs: [] }
    state.byTurn.set(turn, question)
    state.questions.push(question)
    return question
  }

  const stamp = (question, event) => {
    if (question.seq === 0 && typeof event.seq === 'number') question.seq = event.seq
    if (question.time === 0 && typeof event.time === 'number') question.time = event.time
  }

  let sliceStarted = Date.now()
  for (let index = state.processed; index < limit; index += 1) {
    /* A first-time live parse can span a very large Session. Yield between short slices so a
       search arriving mid-build is answered from the old corpus instead of waiting for it. */
    if (Date.now() - sliceStarted >= 12) {
      await new Promise((resolve) => setImmediate(resolve))
      sliceStarted = Date.now()
    }
    const event = events[index]
    if (event === null || typeof event !== 'object') continue

    if (event.type === 'session/title') {
      const value = event.data !== null && typeof event.data === 'object' ? event.data.title : undefined
      if (typeof value === 'string' && value !== '') state.title = value
      continue
    }

    if (event.type === 'turn/start') {
      const data = event.data !== null && typeof event.data === 'object' ? event.data : undefined
      const turn = data !== undefined && typeof data.turn === 'number' ? data.turn : null
      if (turn !== null) {
        state.currentTurn = turn
        state.current = questionFor(turn)
        stamp(state.current, event)
      }
      continue
    }

    if (event.type === 'user/message') {
      const part = readQuestion(event)
      if (part === null) continue
      state.chars += part.text.length
      let question
      if (state.hasTurnBoundary && state.currentTurn !== null) {
        question = questionFor(state.currentTurn)
      } else {
        state.ordinal += 1
        question = questionFor(state.ordinal)
      }
      stamp(question, event)
      question.parts.push(part)
      state.current = question
      continue
    }

    if (event.type === 'assistant/message') {
      const data = event.data !== null && typeof event.data === 'object' ? event.data : undefined
      const message = data !== undefined ? data.message : undefined
      const content = message !== null && typeof message === 'object' ? message.content : undefined
      if (!Array.isArray(content)) continue
      const turn = data !== undefined && typeof data.turn === 'number' ? data.turn : null
      if (state.hasTurnBoundary && turn !== null) {
        state.currentTurn = turn
        state.current = questionFor(turn)
      }
      if (state.current === null) {
        state.ordinal += 1
        state.current = questionFor(state.hasTurnBoundary && turn !== null ? turn : state.ordinal)
      }
      stamp(state.current, event)
      const text = textOfBlocks(content)
      const files = outputFilesOf(content)
      if (text === '' && files.length === 0) continue
      const seq = typeof event.seq === 'number' ? event.seq : state.current.seq
      const paragraphs = splitParagraphs(text)
      for (let position = 0; position < paragraphs.length; position += 1) {
        state.current.paragraphs.push({ seq, kind: 'text', text: paragraphs[position], files: [] })
        state.chars += paragraphs[position].length
      }
      /* A Tool-only step still names files; give them a row of their own so they are searchable. */
      if (files.length > 0 && !files.every((name) => text.includes(name))) {
        state.current.paragraphs.push({ seq, kind: 'file', text: '', files })
        state.chars += files.join(' ').length
      }
      continue
    }
  }
  state.processed = limit

  /* A Turn that started and ended without any searchable content is not a row. */
  const kept = state.questions.filter((question) => question.parts.length > 0 || question.paragraphs.length > 0)
  let displayTitle = state.title
  if (displayTitle === '') {
    for (const question of kept) {
      const first = question.parts.find((part) => part.text !== '')
      if (first !== undefined) {
        displayTitle = previewTitle(first.text)
        break
      }
    }
  }

  const entry = {
    id,
    cwd: header !== null && header !== undefined && typeof header.cwd === 'string' ? header.cwd : '',
    createdAt: header !== null && header !== undefined && typeof header.createdAt === 'number' ? header.createdAt : 0,
    title: state.title,
    displayTitle,
    signature,
    chars: state.chars,
    questions: kept,
  }
  /* Symbol-keyed, so disk JSON never serialises the cyclic parser state. A disk-cache hit has
     no state and falls back to a full parse; an in-memory live entry resumes from its tail. */
  Object.defineProperty(entry, SESSION_PARSE_STATE, { value: state, enumerable: false, configurable: true, writable: true })
  return entry
}

/** Whether a Turn boundary appeared among events appended after the cached parse. */
function hasTurnStartBetween(events, start, end) {
  for (let index = start; index < end; index += 1) {
    const event = events[index]
    if (event !== null && typeof event === 'object' && event.type === 'turn/start') return true
  }
  return false
}

/** In-memory continuation marker for a parsed Session entry (never serialised). */
const SESSION_PARSE_STATE = Symbol('conversation-search parse state')

/** One human question, or null for injected context and non-text inputs. */
function readQuestion(event) {
  const data = event.data !== null && typeof event.data === 'object' ? event.data : undefined
  if (data === undefined) return null
  const source = data.source
  if (source !== null && source !== undefined && typeof source === 'object' && typeof source.kind === 'string') {
    if (source.kind !== 'user' && source.kind !== 'steering') return null
  }
  if (!Array.isArray(data.content)) return null
  const text = textOfBlocks(data.content)
  const files = inputFilesOf(data.content)
  if (text === '' && files.length === 0) return null
  return {
    seq: typeof event.seq === 'number' ? event.seq : 0,
    time: typeof event.time === 'number' ? event.time : 0,
    text,
    files,
    paragraphs: [],
  }
}

/** Join the text blocks of one message, blank-line separated so each block is a paragraph. */
function textOfBlocks(content) {
  let out = ''
  for (const block of content) {
    if (block === null || typeof block !== 'object' || block.type !== 'text') continue
    if (typeof block.text !== 'string') continue
    const text = block.text.trim()
    if (text === '') continue
    out = out === '' ? text : `${out}\n\n${text}`
  }
  return out
}

/** Paragraphs of one message: blank lines separate, runs of whitespace collapse. */
function splitParagraphs(text) {
  const out = []
  for (const part of text.split(/\n\s*\n/)) {
    const normalized = part.replace(/\s+/g, ' ').trim()
    if (normalized !== '') out.push(normalized)
  }
  return out
}

/** Flatten a question into a one-line display title. */
function previewTitle(text) {
  const normalized = String(text).replace(/\s+/g, ' ').trim()
  return normalized.length <= 40 ? normalized : `${normalized.slice(0, 39).trimEnd()}…`
}

/** Attachment titles a question carried. */
function inputFilesOf(content) {
  const out = []
  for (const block of content) {
    if (block === null || typeof block !== 'object') continue
    if (block.type === 'text' || block.type === 'reasoning') continue
    const name = nameOf(block)
    if (name !== undefined) pushUnique(out, name, 4)
  }
  return out
}

/** File names a reply's Tools named: writes, patches, reads and presentations alike. */
function outputFilesOf(content) {
  const out = []
  for (const block of content) {
    if (block === null || typeof block !== 'object' || block.type !== 'tool-call') continue
    const args = parseArguments(block.arguments)
    if (args === undefined) continue
    for (const path of pathsIn(args)) pushUnique(out, path, MAX_FILES)
    for (const path of patchPaths(args)) pushUnique(out, path, MAX_FILES)
  }
  return out
}

/** Parse a Tool call's raw arguments; a non-object or malformed value names nothing. */
function parseArguments(raw) {
  if (raw !== null && typeof raw === 'object') return raw
  if (typeof raw !== 'string' || raw.trim() === '') return undefined
  try {
    const parsed = JSON.parse(raw)
    return parsed !== null && typeof parsed === 'object' ? parsed : undefined
  } catch (error) {
    return undefined
  }
}

/** Every plausible file name one arguments object carries. */
function pathsIn(args) {
  const out = []
  for (const key of PATH_KEYS) {
    const value = args[key]
    if (typeof value === 'string' && value !== '') out.push(value)
  }
  for (const key of ['files', 'paths']) {
    const value = args[key]
    if (!Array.isArray(value)) continue
    for (const item of value) {
      if (typeof item === 'string') out.push(item)
      else if (item !== null && typeof item === 'object') {
        for (const pathKey of PATH_KEYS) {
          if (typeof item[pathKey] === 'string' && item[pathKey] !== '') out.push(item[pathKey])
        }
      }
    }
  }
  return out.filter(looksLikePath).map(basename).filter((name) => name !== '')
}

/** Whether one Tool argument really names a file rather than a label or a command. */
function looksLikePath(value) {
  const text = String(value).trim()
  if (text === '' || text.length > 160) return false
  if (/[\r\n]/.test(text)) return false
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return false
  if (/\s/.test(text)) return false
  return text.includes('/') || text.includes('\\') || /\.[A-Za-z0-9]{1,8}$/.test(text)
}

/** Paths an `apply_patch` body adds, updates, or deletes. */
function patchPaths(args) {
  const out = []
  for (const key of ['patch', 'input', 'diff', 'text']) {
    const value = args[key]
    if (typeof value !== 'string') continue
    for (const line of value.split('\n')) {
      const match = /^\*\*\* (?:Add|Update|Delete) File: (.+)$/.exec(line.trim())
      if (match !== null) out.push(match[1].trim())
    }
  }
  return out.filter(looksLikePath).map(basename).filter((name) => name !== '')
}

function basename(value) {
  const text = String(value).replace(/\\/g, '/')
  const name = text.slice(text.lastIndexOf('/') + 1).trim()
  if (name === '' || name.length > 120 || /[\r\n]/.test(name)) return ''
  return name
}

/** The display name a content block or its attachment carries. */
function nameOf(block) {
  for (const key of NAME_KEYS) {
    const value = block[key]
    if (typeof value === 'string' && value.trim() !== '') return basename(value) || value.trim()
  }
  const attachment = block.attachment
  if (attachment !== null && typeof attachment === 'object') {
    for (const key of NAME_KEYS) {
      const value = attachment[key]
      if (typeof value === 'string' && value.trim() !== '') return basename(value) || value.trim()
    }
  }
  return undefined
}

function pushUnique(list, value, cap) {
  if (list.length >= cap || list.includes(value)) return
  list.push(value)
}

// #endregion

// #region Matching ------------------------------------------------------------

function normalizeWords(query) {
  return String(query)
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '')
    .slice(0, 6)
}

function containsAll(text, words) {
  if (text === '') return false
  const lower = text.toLowerCase()
  for (const word of words) {
    if (lower.indexOf(word) < 0) return false
  }
  return true
}

/** The file names that satisfy every keyword on their own. */
function matchesFiles(files, words) {
  const out = []
  if (!Array.isArray(files)) return out
  for (const name of files) {
    if (containsAll(name, words)) out.push(name)
  }
  return out
}

function countHits(text, words) {
  const lower = text.toLowerCase()
  let total = 0
  for (const word of words) {
    let from = 0
    while (total < 60) {
      const at = lower.indexOf(word, from)
      if (at < 0) break
      total += 1
      from = at + word.length
    }
  }
  return total
}

/** A window of `text` around its earliest keyword. */
function snippetOf(text, words, budget) {
  const lower = text.toLowerCase()
  let anchor = -1
  for (const word of words) {
    const at = lower.indexOf(word)
    if (at >= 0 && (anchor < 0 || at < anchor)) anchor = at
  }
  if (anchor < 0) anchor = 0
  const start = Math.max(0, anchor - Math.floor(budget / 4))
  const end = Math.min(text.length, start + budget)
  const sliced = text.slice(start, end)
  return `${start > 0 ? '…' : ''}${sliced}${end < text.length ? '…' : ''}`
}

function emptyResult(query, scope, started) {
  return {
    query,
    scope,
    sessions: [],
    stats: {
      sessions: 0,
      archivedSessions: 0,
      questions: 0,
      paragraphs: 0,
      indexed: 0,
      truncated: false,
      matchMs: 0,
      tookMs: Date.now() - started,
    },
  }
}

/**
 * Match the corpus and shape the three-layer response.
 *
 * Every returned Session keeps only the questions and paragraphs that matched (plus the
 * containers needed to place them), each flagged with which layer actually hit the keywords.
 */
function searchCorpus(corpus, query, scope, started, filters, paragraphCap, onlySession, archivedSet = null, includeArchived = true) {
  const cap = typeof paragraphCap === 'number' && Number.isFinite(paragraphCap) ? Math.min(50, Math.max(1, Math.floor(paragraphCap))) : MAX_RESULT_PARAGRAPHS
  const matchStarted = Date.now()
  const words = normalizeWords(query)
  const spec = SCOPES[scope]
  const sinceMs = dayStartMs(filters.since)
  const untilMs = dayEndMs(filters.until)
  const turnLimit = filters.turns > 0 ? filters.turns : 0
  const sessions = []
  let archivedSessionCount = 0
  let questionCount = 0
  let paragraphCount = 0
  let truncated = false

  if (words.length > 0) {
    for (const entry of corpus.values()) {
      if (onlySession !== '' && entry.id !== onlySession) continue
      const entryArchived = archivedSet !== null && archivedSet.has(entry.id)
      if (entryArchived && includeArchived === false) continue
      const sessionMatched = spec.session && containsAll(entry.title, words)
      const questions = []
      /* Only the last N Turns of each Session are candidates; the date window narrows further.
         The window is computed from Turn NUMBERS, exactly like the panel's maxTurn - N + 1, so a
         Turn gap (an aborted Turn yields no row) cannot shift the two windows apart. */
      const lastTurn = entry.questions.length === 0 ? -1 : entry.questions[entry.questions.length - 1].turn
      const minTurn = turnLimit > 0 && lastTurn >= 0 ? lastTurn - turnLimit + 1 : Number.NEGATIVE_INFINITY
      for (const question of entry.questions) {
        if (question.turn < minTurn) continue
        if (!inWindow(question.time, sinceMs, untilMs)) continue
        /* The Turn number DSH itself shows; the panel reads the same number off its Chat nodes. */
        const questionNumber = question.turn
        const parts = question.parts
        const partTextHit = spec.question
          ? parts.find((part) => part.text !== '' && containsAll(part.text, words))
          : undefined
        const partFileHit = spec.question
          ? parts.find((part) => matchesFiles(part.files, words).length > 0)
          : undefined
        const matchedPart = partTextHit !== undefined ? partTextHit : partFileHit
        const questionMatched = matchedPart !== undefined
        /* Input files are display metadata: keep them for every scope, match them only for question scope. */
        const questionFiles = []
        for (const part of parts) {
          for (const name of part.files) pushUnique(questionFiles, name, MAX_FILES)
        }
        /* A jump targets the user message that actually matched, not simply the first one. */
        const anchorPart = matchedPart !== undefined ? matchedPart : parts[0]
        const anchorText = anchorPart === undefined ? '' : anchorPart.text
        const anchor = anchorText !== '' ? anchorText.slice(0, ANCHOR_CHARS) : anchorPart === undefined ? '' : anchorPart.files[0] || ''
        const questionSeq = anchorPart === undefined ? question.seq : anchorPart.seq
        const matchedFiles = matchedPart !== undefined && spec.question ? matchesFiles(matchedPart.files, words) : []
        const paragraphs = []
        /* File rows name files; they are not paragraphs, so they never consume a number. The
           panel skips them the same way, which keeps "第 N 段" identical in both views. */
        let paragraphIndex = 0
        let paragraphTotal = 0
        for (let index = 0; index < question.paragraphs.length; index += 1) {
          const paragraph = question.paragraphs[index]
          const isFile = paragraph.kind === 'file'
          if (!isFile) {
            paragraphIndex += 1
            paragraphTotal += 1
          }
          const textMatched = spec.paragraph && !isFile && containsAll(paragraph.text, words)
          const fileHits = spec.paragraph ? matchesFiles(paragraph.files, words) : []
          if (!textMatched && fileHits.length === 0) continue
          paragraphCount += 1
          paragraphs.push({
            seq: paragraph.seq,
            index: isFile ? 0 : paragraphIndex,
            turn: questionNumber,
            kind: isFile ? 'file' : 'text',
            text: isFile ? '' : snippetOf(paragraph.text, words, SNIPPET_CHARS),
            anchor: isFile ? paragraph.files[0] || '' : paragraph.text.slice(0, ANCHOR_CHARS),
            hits: (textMatched ? countHits(paragraph.text, words) : 0) + fileHits.length,
            matched: true,
            textMatched,
            outputFiles: paragraph.files,
            matchedFiles: fileHits,
          })
        }
        if (!questionMatched && paragraphs.length === 0) continue
        /* Text answers first: a Turn with many tool-only steps can otherwise fill the whole
           paragraph budget with repeated file rows and hide the reply itself. */
        const textRows = []
        const fileRows = []
        const seenFiles = new Set()
        for (const row of paragraphs) {
          if (row.kind !== 'file') {
            textRows.push(row)
            continue
          }
          const key = row.outputFiles.join('|')
          if (seenFiles.has(key)) continue
          seenFiles.add(key)
          fileRows.push(row)
        }
        const capped = textRows.slice(0, cap)
        if (capped.length < cap) {
          capped.push(...fileRows.slice(0, cap - capped.length))
        }
        questions.push({
          seq: questionSeq,
          number: questionNumber,
          anchor,
          text: anchorText === '' ? '' : snippetOf(anchorText, words, QUESTION_CHARS),
          matched: questionMatched,
          textMatched: partTextHit !== undefined,
          inputFiles: questionFiles,
          matchedFiles,
          paragraphTotal: textRows.length,
          fileTotal: fileRows.length,
          paragraphs: capped,
        })
        questionCount += 1
      }
      if (!sessionMatched && questions.length === 0) continue
      if (entryArchived) archivedSessionCount += 1
      sessions.push({
        id: entry.id,
        title: entry.title,
        displayTitle: entry.displayTitle === '' ? entry.title : entry.displayTitle,
        cwd: entry.cwd,
        createdAt: entry.createdAt,
        archived: entryArchived,
        matched: sessionMatched,
        questionTotal: entry.questions.length,
        paragraphTotal: entry.questions.reduce((sum, question) => sum + question.paragraphs.length, 0),
        questions: questions.slice(0, MAX_RESULT_QUESTIONS),
      })
      if (sessions.length >= MAX_RESULT_SESSIONS) {
        truncated = true
        break
      }
    }
  }

  return {
    query,
    scope,
    sessions,
    stats: {
      sessions: sessions.length,
      archivedSessions: archivedSessionCount,
      questions: questionCount,
      paragraphs: paragraphCount,
      indexed: corpus.size,
      truncated,
      /* matchMs is the pure matching cost; tookMs also carries index build and response shaping. */
      matchMs: Date.now() - matchStarted,
      tookMs: Date.now() - started,
    },
  }
}

// #endregion
