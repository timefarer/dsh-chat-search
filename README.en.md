# dsh-chat-search

[![ci](https://github.com/timefarer/dsh-chat-search/actions/workflows/ci.yml/badge.svg)](https://github.com/timefarer/dsh-chat-search/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[简体中文](README.md) | English

**Search for DeepSeek Harness (`dsh`)**: find your conversation history across every session or just the
open one. Questions, paragraphs and file names all match; click a result to open the session and land
on the highlighted words. Results expand as session → question → paragraph.

The default window is the last 14 days and the latest 30 turns of each session. Both can be changed
under Plugins → Session search → Settings, or set to unlimited.

> Status: 1.4.1, verified on DSH 0.4.0-rc.1; targets DSH `>=0.2.0-rc.1 <0.5.0-0`. Best effort — the plugin uses a
> few undocumented DOM anchors and client services, so a future DSH release may break it; fixes follow quickly.

## Where it is

- **In-conversation search**: the magnifier in the conversation header, or `Ctrl/Cmd+Alt+K`; results open
  in the right sidebar.
- **Global search**: “Global search” in the left rail, or `Ctrl/Cmd+Alt+Q`; clicking a result opens that
  session.

Both shortcuts can be changed under Settings → General → Shortcuts. `Ctrl/Cmd+F` is no longer taken by
default: file previews permanently use it, but outside files and editors it still opens
conversation search.

## Screenshots

**Global search — every session at once.** Choose one of five search scopes and narrow by date range
and turns per session; results group by session → question → paragraph with the matched words highlighted.

![Global search example: searching for “refund flow” with results grouped by session, question and paragraph](https://raw.githubusercontent.com/timefarer/dsh-chat-search/main/docs/preview-global.en.svg)

**In-conversation search — just the open chat.** The sidebar groups hits by turn and labels each result
with its role (question or reply), paragraph position and hit count; you can also restrict it to
questions or paragraphs.

![Conversation search example: matches in the open conversation](https://raw.githubusercontent.com/timefarer/dsh-chat-search/main/docs/preview-panel.en.svg)

> The conversations and files in these images are fictional example data.

## What it does

- **Text and file names both match**: attachment names, paths in tool arguments and files changed through
  `apply_patch` enter the index; file hits get their own row.
- **Two entry points**: the current session (right sidebar) and every session (full page), using the same
  search.
- **Five scopes**: session + question + paragraph (default), session + question, session only, question
  only, paragraph only.
- **Filter window**: last 14 days and 30 turns per session by default; “Any time” and “Custom” are
  available. A custom range can end at “Today”; a fixed end already in the past is flagged with a
  “Set to today” button.
- **Readable results**: each turn shows the question first, followed by the matching reply paragraphs.
  One click lands on the paragraph and highlights the matched words. When a paragraph has several
  matches, click the specific occurrence in the result snippet: after the jump it is highlighted in
  blue while the others stay amber. Snippets are shown as readable plain text: Markdown markers for
  headings, lists, code fences and emphasis are removed, while code and list text stays visible and
  searchable.
- **Reliable jumps**: history not loaded in the UI is fetched on demand; a click sends at most 3 Host
  requests, and a failure is reported instead of retried forever.
- **Chinese and English**, following the Host language; light and dark themes.

## Install

**In the app (recommended)**

DSH → **Plugins** → **Add plugin** → search `dsh-chat-search` → **Install**.

**Command line**

```sh
dsh plugin add dsh-chat-search
```

Target a specific profile (desktop usually uses `desktop`, plain `dsh web` uses `web`):

```sh
dsh plugin --profile desktop add dsh-chat-search
```

**From source (development)**

```sh
dsh plugin add link:<path-to-this-directory>
```

> Restart DSH completely after installing: the Host half is loaded once at process start, so a page
> refresh is not enough.

## Plugin settings

Open `Plugins → Session search → Settings` (the Overview tab holds the two entry-point examples and notes):

| Setting | Default | Effect |
|---|---|---|
| Default time range | Last 14 days | Default window for new searches: 7 / 14 / 30 days or unlimited |
| Default turns per session | 30 | Only the latest N turns of each session; 0 means unlimited |
| Background index | On | Warms up ~1.5 s after launch, then checks every 15 s and refreshes in the background when older than 30 s. Off = build on search only |
| Disk cache | On | Caches parsed sessions on disk so a restart re-reads only changed sessions. Off = neither read nor write it |
| Ctrl/Cmd+F scope compatibility | On | When on, Ctrl/Cmd+F follows focus: inside a code/plain-text preview it finds in the file; in chat and other areas it opens conversation search. A shortcut already taken by another plugin is not affected by this switch. |
| Include subagent sessions | Off | By default subagent sessions are not indexed; turn on to include them in global indexing and results |
| Include archived sessions | On | Archived sessions stay searchable, but results are read-only: no open or jump actions, with a note to unarchive in DSH first. The summary reports how many archived sessions are included. Off = exclude them from the global index and results |

Shortcuts themselves are not duplicated here: manage them in Settings → General → Shortcuts, where
conflicts are reported and keys can be rebound.

**Why subagents are off by default**: subagent logs can far outnumber top-level conversations. They
consume the 400-session / 8-million-character index budget, push older top-level sessions out, and
flood results with non-target conversations. Turn on “Include subagent sessions” in
`Plugins → Session search → Settings` when you need to search subagent transcripts.

**Archived sessions are read-only**: DSH cannot open an archived session directly. They are still searched by default, but each result is marked “Archived” and explains that the session must be unarchived in DSH first; the session open button and all question or paragraph jump actions are removed. Archived hints use a separate notice banner, the “Archived” badge uses a disabled style, and the summary reports how many archived sessions are included. Turn off “Include archived sessions” to leave them out of the global index and results.

The global result summary keeps only the counts — included archived sessions and excluded subagent or archived sessions. Clicking the version badge (with a small chevron) beside the global search title (e.g. v1.4.1) opens this plugin’s settings page; the first visit to the global page shows a one-time “Click the version to open settings” guide bubble that does not return after closing or clicking. The ⭐ Star link at the bottom of the settings card leads to the [GitHub repository](https://github.com/timefarer/dsh-chat-search).

Background refreshes are silent: they never show “Building the index…” or interrupt the current page.
Only a cold start (no cache) and the manual “Refresh index” button show progress.

## Privacy

- Reads **local** session logs only, through the Host's `sessionQuery` service.
- Writes three kinds of files under `~/.dsh/conversation-search/`: `recent.json` (last 8 queries),
  `filters.json` (filter window) and `index/v1/*.json` (per-session index cache, about 4 MB).
- **No external network**: the only request is browser → this plugin's own Host route, same origin,
  loopback, and missing browser credentials return 401.

### About the market's “network” badge

The market's “What it can do” list comes from a static scan: any `fetch(` marks the plugin as “network”,
without looking at where the request goes. This plugin's only call is:

```
page → POST /conversation-search/api (same origin, loopback, browser credential required)
```

There are no external URLs, no telemetry, and no update checks.

## Compatibility and limits

- Targets DSH `>=0.2.0-rc.1 <0.5.0-0` (0.2.0-rc.1 through 0.4.x; verified on 0.4.0-rc.1); uses the official `slots` / `sidebar` / `shortcuts` / `webServer` /
  `sessionQuery` / `uiWorkspace` APIs, plus the `data-chat-node-key` and `data-chat-flow` DOM anchors.
- The index is rebuilt at most every 30 s; corpora are capped at 400 sessions / 8M characters, and the
  global page reports the actual coverage when a cap is hit. One response returns at most 30
  sessions × 12 questions × 8 paragraphs.
- No regex mode, no injected-context toggle, no HTTP search endpoint for other tools.
- The first index build runs on the Host main thread; background maintenance only re-reads changed
  sessions.
- In-conversation search covers loaded messages plus the Host index's full history; a jump can only land
  on history the Host can load.
- Debug: run `__dshChatSearchDebug = true` in DevTools and look for `[dsh-chat-search]` logs.

## Development

```powershell
npm run check   # node --check on both halves
npm test        # headless Host suite + headless client suite
```

Both suites are dependency-free: the Host suite folds synthetic session logs and drives the HTTP route;
the client suite loads `client.js` with a minimal React runtime and asserts the registrations, the panel
tree, the global page, the jump payload, the filter window and the shortcuts.

Design notes: [`docs/SHOWCASE.md`](docs/SHOWCASE.md), [`docs/FEATURES.md`](docs/FEATURES.md); known
limits: [`docs/KNOWN-ISSUES.md`](docs/KNOWN-ISSUES.md).

## License

[MIT](LICENSE)
