![Global search example: searching for “refund flow” with results grouped by session, question and paragraph and the matched words highlighted](preview-global.en.svg)

**Search your conversation history — every session or just the open one. Paragraphs, questions and file names all match; click a result to open the session and land on the highlighted words.**

1. **Text and file names together** — attachment names, paths in tool arguments and files changed through `apply_patch` all enter the index; a file hit gets its own row.
2. **Two entry points, one search** — the right sidebar searches the open conversation; “Global search” in the left rail searches every session. Both show the same “Turn N / Paragraph M”.
3. **Results expand as session → question → paragraph** — see the question of each turn first, then the matching reply paragraphs; one click lands on the paragraph and highlights the match. When a paragraph has several matches, click the specific occurrence in the result snippet: after the jump it is highlighted in blue while the others stay amber. Snippets show readable plain text: Markdown markers for headings, lists, code fences and emphasis are removed, while code and list text remains visible and searchable.
4. **Filters never expire silently** — defaults are the last 14 days and 30 turns per session; choose 7 / 14 / 30 days, Any time or Custom. A custom end can be “Today”; a fixed end already in the past is flagged with a “Set to today” button.
5. **Jumps stay reliable** — history not loaded in the UI is fetched on demand; one click sends at most 3 Host requests, reports a failure and stops instead of retrying forever.
6. **Quiet background upkeep** — the index warms up about 1.5 s after launch, then a light check every 15 s refreshes it in the background once it is older than 30 s. Background refreshes are silent: no progress bar, no interruption. The disk cache means a restart re-reads only changed sessions.

![In-conversation search example: the open conversation in the centre, with the right sidebar listing matching questions and reply paragraphs by turn](preview-panel.en.svg)

**Where to open it**: the magnifier in the conversation header or `Ctrl/Cmd+Alt+K` opens conversation search; “Global search” in the left rail or `Ctrl/Cmd+Alt+Q` searches every session. Shortcuts can be changed under Settings → General → Shortcuts. The plugin page adjusts the default time range, default turns, background index, disk cache, and whether `Ctrl/Cmd+F` stays available in a plain chat area. When Ctrl/Cmd+F scope compatibility is on, Ctrl/Cmd+F follows focus: inside a code/plain-text preview it finds in the file; in chat and other areas it opens conversation search. A shortcut already taken by another plugin is not affected by this switch.
