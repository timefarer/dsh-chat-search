**One search, two entry points.** Global search in the left rail covers every session; the sidebar on the right searches just the open conversation. Both share the same scope, date and turn filters, and present results as session → question → paragraph.

**Global search** — search every session from the left rail.

![Global search example: results grouped by session, question and paragraph with the matched words highlighted](preview-global.en.svg)

**Conversation search** — search just the open conversation from its right sidebar.

![Conversation search example: the right sidebar grouping matching questions and reply paragraphs by turn](preview-panel.en.svg)

**Details worth knowing**

- **Questions, paragraphs and file names all match** — attachment names, paths in tool arguments and files changed through `apply_patch` all enter the index; a file hit gets its own row.
- **Pick the exact hit inside a paragraph** — when a paragraph has several matches, click the specific occurrence in the result snippet. After the jump, that occurrence is blue while the others stay amber. Snippets use readable plain text: Markdown markers for headings, lists, code fences and emphasis are removed, while code and list text remains visible and searchable.
- **Filters never expire silently** — the defaults are the last 14 days and 30 turns per session; choose Any time or Custom. A fixed end date already in the past is flagged with a “Set to today” button.
- **Quiet background upkeep** — the index warms up about 1.5 s after launch, then a light check every 15 s refreshes it in the background once it is older than 30 s. A streaming session waits for its event count to settle before rebuilding, and a search itself never triggers a rebuild. Background refreshes show no progress and never interrupt the page; the disk cache re-reads only changed sessions after a restart.
- **Subagent sessions are excluded by default** — this keeps them from crowding out main-session results or filling the index budget. To search them, turn on “Include subagent sessions” in Settings.
- **Archived sessions are read-only** — they remain searchable by default, but each result is marked “Archived”, exposes no open or jump actions, and explains that the session must be unarchived in DSH first. Turn off “Include archived sessions” in Settings when you do not need them.
- **Click the version to open Settings** — the global result summary keeps only the counts; clicking the small version badge (with a chevron) beside the global search title (e.g. v1.4.1) opens this plugin’s settings page. The first visit to the global page shows a one-time “Click the version to open settings” guide bubble; it does not return after closing or clicking the version. A ⭐ Star link at the bottom of the settings card leads to the [GitHub repository](https://github.com/timefarer/dsh-chat-search).
