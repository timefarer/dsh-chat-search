# 更新记录

## 1.4.3

- **全新插件 Logo**：换用「镜泡同构」标记——对话气泡的轮廓兼作放大镜镜片，气泡尾巴与手柄自然衔接。插件图标、左栏「全局搜索」入口和右侧开始页的「会话搜索」引导胶囊统一使用这一标志；入口与引导胶囊使用单色版，自动跟随浅色/深色主题。
- **统一搜索图标**：会话标题栏的搜索按钮、会话搜索面板标题与两个搜索框统一使用同一个简洁放大镜图标，不再混用不同样式的搜索图标。
- **修复搜索结果的落点蓝条与关键词错位**：点击表格类段落时，蓝条只覆盖该表格，不再盖到同一条消息里更靠前的段落；由引导文字加分点列表组成的段落，蓝条会同时覆盖引导文字和列表，准确定位到关键词所在行。表格结果也会居中显示在该表格，不再停在更早的段落；普通段落的跳转与关键词高亮保持不变。
- **设置页 Star 提示更低调**：去掉设置页底部 Star 引导的外框，保留一整条与设置区分的浅背景与原来的 12px 字号；提示文字与右侧蓝色链接都更淡，整条位置略微下移，鼠标移上去或键盘聚焦时才提高对比度。

**English**

- **New plugin logo**: a “bubble lens” mark in which the speech-bubble outline doubles as the magnifying-glass lens, with the bubble tail joining the handle. The plugin icon, the “Global search” entry in the left rail, and the “Session search” guide capsule on the start page now share this mark; the entry and capsule use a monochrome version that follows the light or dark theme.
- **Unified search icons**: the conversation-header search button, the session-search panel title, and both search boxes now use the same simple magnifying-glass icon.
- **Fixed landing-rail misalignment**: when a result lands on a table paragraph, the blue rail now covers that table instead of extending up into an earlier paragraph of the same message. When a paragraph is a lead-in line followed directly by a bulleted list, the rail now covers both the lead-in and the list so it reaches the line containing the keyword. A table result is now also centred on that table instead of stopping at an earlier paragraph; ordinary jumps and keyword highlighting are unchanged.
- **A quieter Star prompt in Settings**: the Star invitation at the bottom of the settings page loses its border but keeps a soft background that separates it from the settings, along with the original 12px text size. Its message and blue link are softer in color, and the whole row sits a little lower; contrast increases only on hover or keyboard focus.

## 1.4.2

- **优化“已归档会话”的搜索体验**：新增「包含已归档会话」设置（默认开启），开启设置后已归档会话仍可被全局搜索命中，但结果会标注「已归档」并说明无法打开，关闭该设置后，已归档会话不进入全局索引与结果；搜索结果说明会显示当前结果所含的已归档会话数或已排除的已归档会话数。
- **全局搜索面板增加设置入口**：点击版本号（如 v1.4.2），可跳转到当前插件的设置页面；
- **优化全局搜索面板文案**：全局搜索结果中尽可能的去掉干扰信息，提升用户的阅读体验
- **深色主题下的控件与强调色显示修正**：设置页的保存按钮和开关在深色主题下不再出现白底近白字或颜色反转；保存按钮、开关滑块，以及搜索页和会话搜索面板的强调色、选中态、边框、焦点高亮、加载动画与命中高亮统一使用随主题调整的语义颜色，浅色与深色主题下均保持可读。
- **自定义日期输入不会在输入过程中改写日期**：在自定义日期中逐段输入结束日期的年、月、日时，中间值不再立即触发“开始日期晚于结束日期就交换”的校验；只有离开输入框或按回车提交后才校验，必要时交换开始与结束日期。连续输入月份（如 11）时，开始日期不会再被提前改成别的日期。

**English**

- **Better archived-session search**: Added an “Include archived sessions” setting (on by default). When it is on, archived sessions can still be found by global search, but their results are marked “Archived” and explain that they cannot be opened. Turn the setting off to keep archived sessions out of the global index and results. The search summary shows how many archived sessions are included or excluded.
- **Settings shortcut on the global search page**: Click the version number (e.g. v1.4.2) to open this plugin’s settings page.
- **Cleaner text on the global search page**: Less distracting text in global search results makes them easier to read.
- **Better readability for controls and accents in dark theme**: In Settings, the Save button and switches no longer show white-on-near-white text or inverted colors in dark theme. The Save button, switch thumbs, and the accent colors, selected states, borders, focus rings, loading indicators, and hit highlights on both search surfaces now use theme-aware colors that stay readable in light and dark themes.
- **Custom date entry no longer changes dates while you type**: While you enter the year, month and day of the end date, intermediate values no longer cause the start and end dates to swap. They are checked (and swapped if needed) only when you leave the field or press Enter, so typing a month such as 11 no longer changes the start date.

## 1.4.1

本版包含设置页输入框聚焦样式修复，并完整保留 **1.4.0 的功能更新**。从 1.3.3 直接升级的用户会一并获得下面「1.4.0 的更新」的全部内容；已经使用 1.4.0 的用户只需看下面的 1.4.1 修正。

### 1.4.1 的变更

- **设置页输入框聚焦样式修正**：设置页的「默认每会话轮次」输入框与「默认时间范围」下拉按钮获得焦点时，边框直接变为 DSH 业务蓝，不再叠加带偏移的描边，避免旧边框与新高亮同时可见。

### 1.4.0 的更新（已包含在本版）

- **全局搜索默认排除子代理会话**：子代理会话也是独立的会话日志，数量可能远多于主对话；它们会占用 400 会话 / 800 万字符的索引额度，并淹没主会话的结果。现在默认跳过 `origin: "subagent"`（旧日志以 `delegationDepth > 0` 兜底）；如需检索，可在插件页开启「包含子代理会话」。
- **语料覆盖情况可见**：全局页会显示被排除的子代理数量；达到会话数或字符数上限时，会直接给出已索引 / 符合条件的会话数与字符覆盖，不再让较早的会话静默消失。该提示与“仅显示前 N 个会话”的结果条数上限分开。
- **最近搜索可一键清空**：最近搜索移到搜索框下方一行；清空操作立即生效，并同步清除页面与磁盘记录，持久化失败时自动恢复。之后的搜索会重新记录。
- **长会话、流式回复和重复检索更稳定**：相同条件的重复查询优先复用结果；内存中已有语料时不再等待整库重建；后台索引不会因活跃会话事件数持续变化而反复重建，live 会话只解析新增事件并分时让出主线程；持久化会话按文件大小/修改时间复用解析结果。快速查询不闪加载提示，只有超过 500ms 才显示，并保留 90 秒超时保护。
- **跳转、等待和界面更一致**：点击结果后，全局页和会话搜索都会显示贴合所在面板的等待蒙版；全局蒙版铺满内容列，会话蒙版覆盖到「会话搜索」标题栏和面板底边。等待文案沿用“正在打开会话并定位…”→“正在定位到第 N 段…”，落地即撤；返回全局页时已有结果保持稳定，跳转后的选中行与关键词高亮不丢失。会话结果在回复生成中不再额外变暗，蒙版下也不再重复显示「加载中…」；全局页取消蓝色选中态，蓝色只保留给会话搜索面板与对话落点之间的对应。
- **搜索提示与文案统一**：全局和会话搜索框共用同一提示“支持模糊搜索，多个关键词用空格分隔”；空结果和“搜索范围”使用同一文案；中文界面统一用“搜索”。功能说明、范围和统计统一使用“问题 / 段落”，每条结果的角色标签保留“提问 / 回复”。会话搜索的空态说明也精简为与全局一致的表达。
- **等待说明（临时）**：全局搜索超过 2.5 秒仍未返回时，会明确说明仍在等待 DSH；若刚从大会话返回，DSH 可能仍在处理数据；下方仍是旧结果时会标注为上一次搜索。该说明不缩短实际等待，也不宣称问题已修复，DSH 修复根因后会移除。
- **其他改进**：插件设置页输入框边界更清晰；全局结果的具体命中词可单独点击，整行点击默认选中第一处；从会话返回全局搜索不再误显示整页「正在建立索引…」；相对时间筛选不再显示原始键名。
- **已知问题（DSH 侧，尚未修复）**：DSH 0.4.0-rc.1 在渲染包含大量事件且带交付文件卡片的回合时，可能在 Host 主线程全量复制会话，使全局搜索等请求排队数十秒。根因已定位到 DSH，修复需等待上游；本插件只提供等待说明，无法消除这段阻塞。
- **升级提示**：1.4.0 默认不再索引子代理会话；如果依赖这部分内容，请在插件页打开「包含子代理会话」。无需手工修改配置文件。
- **兼容范围**：支持 DSH `>=0.2.0-rc.1 <0.5.0-0`（0.2.0-rc.1 至 0.4.x）；已在 DSH 0.4.0-rc.1 上验证，不包含 0.5.0 及其预发布版本。

**English**

This release includes the settings-control focus fix and **all of the 1.4.0 feature updates**. If you upgrade directly from 1.3.3, the included 1.4.0 updates below apply as well; if you already use 1.4.0, only the 1.4.1 fix is new.

### Changes in 1.4.1

- **Settings control focus fixed**: focusing the default-turns input or the default-time-range trigger now turns its border directly into DSH business blue. The offset outline that left the old border visible is gone.

### Included updates from 1.4.0

- **Subagent sessions are excluded from global search by default**: subagent sessions are separate logs and can far outnumber top-level conversations. They consume the 400-session / 8-million-character index budget and crowd out main results. They are now skipped by default (`origin: "subagent"`, with a `delegationDepth > 0` fallback for older logs). Turn on **Include subagent sessions** on the plugin page to search them again.
- **Coverage is visible**: the global page reports excluded subagent sessions. When the session or character limit is reached, it shows how many eligible sessions were indexed and how much text is covered, instead of silently dropping older sessions. This is separate from the result cap.
- **Recent searches can be cleared in one click**: recent searches sit in one row under the search box. Clearing takes effect immediately and removes both the on-page and on-disk history; if persistence fails, the list is restored. Later searches start recording again.
- **More stable with long histories, streaming replies, and repeated searches**: identical queries reuse remembered results; with an in-memory corpus, searches no longer wait for a full rebuild; the background index does not rebuild again and again while a live session keeps growing, and live sessions fold only new events with cooperative yielding. Stored sessions reuse parsed results by file size/mtime. Fast searches do not flash a loading indicator; loading appears after 500ms with a 90-second watchdog.
- **More consistent jumps, waits, and masks**: clicking a result shows a wait mask scoped to the global page or the session-search panel. The global mask fills its content column; the session mask covers the tab title and reaches the pane’s bottom edge. Stage copy runs “Opening the session and locating…” → “Locating paragraph N…” and clears on landing. Returning to global keeps remembered results stable; selected rows and keyword highlights survive a jump. Session results no longer dim while a reply is still running, and the duplicate “Loading…” line under the mask is gone. The global page no longer uses blue selection; blue is reserved for the mapping between panel results and conversation paragraphs.
- **Unified search prompts and copy**: both search boxes share “Fuzzy search; separate keywords with spaces”; empty-result and scope labels share the same wording; the Chinese UI uses “搜索” consistently. Descriptions, scopes, and counts use “question / paragraph” as search targets while each result row keeps its role label (You / Reply). The session-search empty hint is shorter and matches the global page.
- **Long-wait notice (temporary)**: when a global search is still waiting after 2.5 seconds, the page says it is waiting for DSH and notes that DSH may still be processing session data after returning from a large session. If old results are on screen, it labels them as the previous search. The notice does not shorten the wait or claim the issue is fixed, and will be removed when DSH fixes the root cause.
- **Other improvements**: clearer borders on plugin-page inputs; individual hit words in global results are clickable and clicking a row selects the first hit; returning from a session no longer flashes a full-page “Building the index…”; relative time filters no longer show raw key names.
- **Known issue (DSH side, not fixed)**: on DSH 0.4.0-rc.1, rendering a large turn with deliverable file cards can cause DSH to copy a whole live session on its Host thread, queueing global search and other requests for tens of seconds. The root cause is in DSH and awaits an upstream fix; this plugin can only explain the wait and cannot remove the stall.
- **Upgrade note**: 1.4.0 excludes subagent sessions by default. If you rely on them, turn on **Include subagent sessions** on the plugin page. No manual config migration is needed.
- **Compatibility**: supports DSH `>=0.2.0-rc.1 <0.5.0-0` (0.2.0-rc.1 through 0.4.x); verified on DSH 0.4.0-rc.1 and excludes 0.5.0 and its prereleases.

## 1.4.0

- **全局搜索默认排除子代理会话**：子代理会话也是独立的会话日志，数量可能远多于主对话；它们会占用 400 会话 / 800 万字符的索引额度，并淹没主会话的结果。现在默认跳过 `origin: "subagent"`（旧日志以 `delegationDepth > 0` 兜底）；如需检索，可在插件页开启「包含子代理会话」。
- **语料覆盖情况可见**：全局页会显示被排除的子代理数量；达到会话数或字符数上限时，会直接给出已索引 / 符合条件的会话数与字符覆盖，不再让较早的会话静默消失。该提示与“仅显示前 N 个会话”的结果条数上限分开。
- **最近搜索可一键清空**：最近搜索移到搜索框下方一行；清空操作立即生效，并同步清除页面与磁盘记录，持久化失败时自动恢复。之后的搜索会重新记录。
- **长会话、流式回复和重复检索更稳定**：相同条件的重复查询优先复用结果；内存中已有语料时不再等待整库重建；后台索引不会因活跃会话事件数持续变化而反复重建，live 会话只解析新增事件并分时让出主线程；持久化会话按文件大小/修改时间复用解析结果。快速查询不闪加载提示，只有超过 500ms 才显示，并保留 90 秒超时保护。
- **跳转、等待和界面更一致**：点击结果后，全局页和会话搜索都会显示贴合所在面板的等待蒙版；全局蒙版铺满内容列，会话蒙版覆盖到「会话搜索」标题栏和面板底边。等待文案沿用“正在打开会话并定位…”→“正在定位到第 N 段…”，落地即撤；返回全局页时已有结果保持稳定，跳转后的选中行与关键词高亮不丢失。会话结果在回复生成中不再额外变暗，蒙版下也不再重复显示「加载中…」；全局页取消蓝色选中态，蓝色只保留给会话搜索面板与对话落点之间的对应。
- **搜索提示与文案统一**：全局和会话搜索框共用同一提示“支持模糊搜索，多个关键词用空格分隔”；空结果和“搜索范围”使用同一文案；中文界面统一用“搜索”。功能说明、范围和统计统一使用“问题 / 段落”，每条结果的角色标签保留“提问 / 回复”。会话搜索的空态说明也精简为与全局一致的表达。
- **等待说明（临时）**：全局搜索超过 2.5 秒仍未返回时，会明确说明仍在等待 DSH；若刚从大会话返回，DSH 可能仍在处理数据；下方仍是旧结果时会标注为上一次搜索。该说明不缩短实际等待，也不宣称问题已修复，DSH 修复根因后会移除。
- **其他改进**：插件设置页输入框边界更清晰；全局结果的具体命中词可单独点击，整行点击默认选中第一处；从会话返回全局搜索不再误显示整页「正在建立索引…」；相对时间筛选不再显示原始键名。
- **已知问题（DSH 侧，尚未修复）**：DSH 0.4.0-rc.1 在渲染包含大量事件且带交付文件卡片的回合时，可能在 Host 主线程全量复制会话，使全局搜索等请求排队数十秒。根因已定位到 DSH，修复需等待上游；本插件只提供等待说明，无法消除这段阻塞。
- **升级提示**：1.4.0 默认不再索引子代理会话；如果依赖这部分内容，请在插件页打开「包含子代理会话」。无需手工修改配置文件。
- **兼容范围**：支持 DSH `>=0.2.0-rc.1 <0.5.0-0`（0.2.0-rc.1 至 0.4.x）；已在 DSH 0.4.0-rc.1 上验证，不包含 0.5.0 及其预发布版本。

**English**

- **Subagent sessions are excluded from global search by default**: subagent sessions are separate logs and can far outnumber top-level conversations. They consume the 400-session / 8-million-character index budget and crowd out main results. They are now skipped by default (`origin: "subagent"`, with a `delegationDepth > 0` fallback for older logs). Turn on **Include subagent sessions** on the plugin page to search them again.
- **Coverage is visible**: the global page reports excluded subagent sessions. When the session or character limit is reached, it shows how many eligible sessions were indexed and how much text is covered, instead of silently dropping older sessions. This is separate from the result cap.
- **Recent searches can be cleared in one click**: recent searches sit in one row under the search box. Clearing takes effect immediately and removes both the on-page and on-disk history; if persistence fails, the list is restored. Later searches start recording again.
- **More stable with long histories, streaming replies, and repeated searches**: identical queries reuse remembered results; with an in-memory corpus, searches no longer wait for a full rebuild; the background index does not rebuild again and again while a live session keeps growing, and live sessions fold only new events with cooperative yielding. Stored sessions reuse parsed results by file size/mtime. Fast searches do not flash a loading indicator; loading appears after 500ms with a 90-second watchdog.
- **More consistent jumps, waits, and masks**: clicking a result shows a wait mask scoped to the global page or the session-search panel. The global mask fills its content column; the session mask covers the tab title and reaches the pane’s bottom edge. Stage copy runs “Opening the session and locating…” → “Locating paragraph N…” and clears on landing. Returning to global keeps remembered results stable; selected rows and keyword highlights survive a jump. Session results no longer dim while a reply is still running, and the duplicate “Loading…” line under the mask is gone. The global page no longer uses blue selection; blue is reserved for the mapping between panel results and conversation paragraphs.
- **Unified search prompts and copy**: both search boxes share “Fuzzy search; separate keywords with spaces”; empty-result and scope labels share the same wording; the Chinese UI uses “搜索” consistently. Descriptions, scopes, and counts use “question / paragraph” as search targets while each result row keeps its role label (You / Reply). The session-search empty hint is shorter and matches the global page.
- **Long-wait notice (temporary)**: when a global search is still waiting after 2.5 seconds, the page says it is waiting for DSH and notes that DSH may still be processing session data after returning from a large session. If old results are on screen, it labels them as the previous search. The notice does not shorten the wait or claim the issue is fixed, and will be removed when DSH fixes the root cause.
- **Other improvements**: clearer borders on plugin-page inputs; individual hit words in global results are clickable and clicking a row selects the first hit; returning from a session no longer flashes a full-page “Building the index…”; relative time filters no longer show raw key names.
- **Known issue (DSH side, not fixed)**: on DSH 0.4.0-rc.1, rendering a large turn with deliverable file cards can cause DSH to copy a whole live session on its Host thread, queueing global search and other requests for tens of seconds. The root cause is in DSH and awaits an upstream fix; this plugin can only explain the wait and cannot remove the stall.
- **Upgrade note**: 1.4.0 excludes subagent sessions by default. If you rely on them, turn on **Include subagent sessions** on the plugin page. No manual config migration is needed.
- **Compatibility**: supports DSH `>=0.2.0-rc.1 <0.5.0-0` (0.2.0-rc.1 through 0.4.x); verified on DSH 0.4.0-rc.1 and excludes 0.5.0 and its prereleases.

## 1.3.3

- **首次点击就生效**：会话搜索的结果已经出现、但对应的对话消息还没渲染出来时，点击不再像没反应。结果行会立刻保持选中并显示「正在定位并跳转…」，消息一行渲染出来就自动完成跳转，不需要再点第二次。需要更早历史时也会先短暂等待再自动翻页；连续点击时以最后一次为准。
- **蓝条与命中段落对齐**：落点蓝条现在覆盖整个渲染块（段落、列表、表格、代码块），不会只盖住第一行；长消息的落地校正只围绕命中的段落或命中词，不再把视图推到偏离命中的位置。平滑滚动完成前也不再抢着校正。
- **多命中时可以选中具体那一处**：同一段有多个命中时，可以直接点击结果片段里对应的命中词；跳转后选中的命中显示为蓝色，其余命中保持黄色，结果片段里选中的那一处也同步变蓝。点击整行或按回车时默认选中第一处。
- **结果片段改为可读纯文本**：去掉标题、列表、引用、代码围栏、表格分隔线、加粗和行内代码等 Markdown 标记；列表与代码里的文字仍然显示并参与搜索。标题、列表项和表格行也能准确匹配到渲染后的对话段落。
- **跳转箭头更淡**：结果行末尾的跳转箭头默认使用低对比度并降低不透明度，鼠标悬停或键盘聚焦时才恢复主题蓝色。

**English**

- **The first click now lands**: when a conversation-search result is already visible but its message row is still rendering, the click no longer looks ignored. The row stays selected and “Locating and jumping…” stays up; the jump completes automatically as soon as the row appears, with no second click needed. When older history is needed, the plugin briefly waits for the row before paging; a newer click replaces any pending jump.
- **The blue rail follows the hit paragraph**: the landing rail now covers the whole rendered block (paragraph, list, table, code block) instead of just the first line. Long messages no longer have their correction pass centred on the whole message and scroll away from the hit; centring waits for the smooth scroll to finish.
- **Choose the exact match in a multi-hit paragraph**: each highlighted occurrence in a result snippet is clickable. After the jump the chosen occurrence is blue while the others stay amber, and the selected mark in the snippet turns blue as well. Clicking the row background or pressing Enter selects the first occurrence.
- **Readable plain-text snippets**: Markdown markers for headings, lists, quotes, code fences, table separators, bold and inline code are removed from snippets; text inside lists and code blocks stays visible and searchable. Headings, list items and table rows also match their rendered paragraph correctly.
- **Lighter jump arrows**: the arrow at the end of each result uses a low-contrast colour and reduced opacity by default, turning brand blue only on hover or keyboard focus.

## 1.3.2

- **后台索引常驻**：DSH 启动约 1.5 秒后先预热一次；之后每 15 秒做一次轻量检查，索引超过 30 秒就在后台自动刷新。第一次打开搜索通常已就绪。搜索与后台刷新共用同一次构建，不会重复计算；新消息会立即参与搜索，不用等后台那一轮。
- **后台刷新不再打扰**：自动刷新时不显示进度、不切换页面；只有冷启动（缓存为空）和手动刷新才显示进度。磁盘缓存照常生效，只重读有变化的会话。
- **Ctrl/Cmd+F 场景兼容**：默认快捷键改为 `Ctrl/Cmd+Alt+K`（被占用时依次尝试 J、E），不再与「新版文件预览」的固定快捷键冲突。插件页可开启「Ctrl/Cmd+F 场景兼容」：开启后，`Ctrl/Cmd+F` 按焦点分工——焦点在代码/纯文本预览内时查找文件内容，在聊天等区域时打开会话搜索；其他插件占用的场景不受此开关控制。
- **插件页直接配置**：默认时间范围、默认每会话轮次、后台索引、磁盘缓存、Ctrl/Cmd+F 场景兼容。时间范围使用自绘下拉菜单（与触发按钮留有间隔、圆角、带选中勾选）。
- **跳转等待有提示**：点全局搜索结果后顶部显示「正在打开会话并定位…」；点会话搜索面板中的结果时显示「正在定位并跳转…」，直到跳转完成；会话搜索面板中等待历史加载时，之前隐藏的加载横幅也会显示出来。
- 修复筛选栏在「最近 7 天」等预设下误显示「已自定义」标签的问题。

**English**

- **Always-on background index**: about 1.5 seconds after DSH starts, the index warms up once; a light check every 15 seconds then refreshes it in the background once it is older than 30 seconds, so the first search is usually ready. Searches share the same build with a background refresh instead of doing the work twice, and new messages are searchable immediately without waiting for the background pass.
- **Quiet background refreshes**: automatic refreshes show no progress and never swap the page; only a cold start (empty cache) or a manual refresh shows progress. The disk cache still re-reads only changed sessions.
- **Ctrl/Cmd+F scope compatibility**: the default shortcut is now `Ctrl/Cmd+Alt+K` (falling back to J, then E when taken), so it no longer clashes with the fixed shortcut of DSH's new file preview. The plugin page can turn on “Ctrl/Cmd+F scope compatibility”: Ctrl/Cmd+F follows focus — inside a code/plain-text preview it finds in the file, while chat and other areas open conversation search; a shortcut already taken by another plugin is not affected by this switch.
- **Settings directly on the plugin page**: default time range, default turns per session, background index, disk cache, and Ctrl/Cmd+F scope compatibility. The time range uses a custom dropdown with a gap under the trigger, rounded corners and a check mark on the selected option.
- **Visible wait feedback for jumps**: clicking a Global search result shows “Opening the session and locating…” at the top; clicking a session-search result shows “Locating and jumping…” until the jump finishes. The loading banner that was previously hidden while the panel waits for older history is shown again.
- Fixed the “Custom” badge that appeared wrongly in the filter bar for presets such as “Last 7 days”.

## 1.3.1

- **修掉插件页的「未能完成同步」**：1.3.0 在 Web 端注册快捷键失败时，会抛 `ReferenceError: error is not defined`，插件页因此显示红色同步提示；现在报错路径不会再中断插件加载。
- **快捷键被占用时不再中断注册**：`Ctrl+F` 等组合已被别的命令占用时，本插件仍会出现在 `设置 → 通用设置 → 快捷键` 里（无默认键，可手动设置），按键监听照常工作。

**English**

- **Fixed the plugin-page "could not finish syncing" error**: on the Web runtime, a failed shortcut registration in 1.3.0 threw `ReferenceError: error is not defined`; that path no longer aborts plugin loading.
- **Occupied shortcut combinations no longer abort registration**: the commands still appear in Settings (unbound and rebindable), and the key listener keeps working.

## 1.3.0

这版主要解决两件事：**升级 DSH 后插件别坏**，以及**筛选条件别再“看起来对、其实已过期”**；顺手补齐了会话内点结果跳不过去的问题。

- **升级到 DSH 0.3.0 后，插件继续可用**
  - 升级后 `设置 → 通用设置 → 快捷键` 重新能看到「会话搜索」「全局搜索」，也能改键；以前 Web 端会“按键能用，但设置里找不到”。
  - 快捷键注册失败会在控制台留下明确提示，不再悄悄消失。
  - 文件改动仍会进入文件名索引：DSH 默认走 `apply_patch` 后，补丁里的文件路径照样能被搜到。

- **筛选窗口不再“过期了却看不出来”**
  - 用户场景：上周设了「11/23 ~ 12/03」，这周再搜，结果永远少了几天，很容易以为插件坏了。
  - 现在保存的是意图（最近 7 / 14 / 30 天、不限、自定义），相对范围每次按今天现算，放几天都不会漏新内容。
  - 自定义时可以勾「至今」；固定结束日已经早于今天时，筛选行会直接提示，并给一个「改为今天」按钮。
  - 右侧栏保持紧凑：只放「最近 14 天 / 不限 / 自定义」。

- **会话内的结果也能点开了**
  - 以前面板里只有已加载的消息能跳，其余点了没反应；现在会按需把那段历史加载出来再定位，和全局搜索一致。
  - 每次点击最多 3 次宿主请求，约 7 秒没落点就停下；失败会提示「这段历史暂时加载不出来」。
  - 同一会话失败后不再反复尝试，避免坏会话被点一次卡一次。

## 1.2.9

- **会话内搜索覆盖全部历史**：已加载的消息仍走本地 DOM（打字即时、能搜到正在生成的回复），未加载的更早轮次改从 Host 语料补齐；搜索不再触发宿主的「加载更早历史」，那条会刷 404 的路径从搜索流程里消失。
- **跳转提示分两段**：「正在打开会话…」在点击后立刻出现；进入会话后若已定位成功就直接收起，没落点才切到「正在定位到第 N 段…」，不再先白屏、后弹窗。
- **历史不可用时不再反复请求**：删除「加载全部」入口；点中未加载的结果只提示「当前无法跳转」，不会再去分页。会话历史异常时也记住结论，避免下次重复触发。
- **统计行不再显示缓存命中**：`缓存 37/37` 对普通用户意义不大，先移除；缓存本身仍生效，后续用独立的“缓存看板”展示命中率、体积与清理。

## 1.2.8

- **重启不再全量重建索引**：解析结果按会话缓存到 `~/.dsh/conversation-search/index/v1/`，用日志文件的大小与修改时间判断是否变化，只重解析改动过的会话；当前机器实测 52 个会话中 **37/37 命中缓存**，缓存共 38 个文件、约 4MB。目录布局不认识或缓存损坏时自动退回全量重建，不影响搜索。
- **搜索即高亮**：在会话面板输入关键词后，对话区里当前可见的命中会自动标黄，不必先点某条结果；点击结果仍会把范围收窄到那一段，清空关键词即撤销。
- **超出的结果可以展开**：行尾从静态的「还有 N 段未显示」改为可点击的「显示全部 N 段」，点一下只补这一轮的剩余段落（上限 50），加载中显示转圈；计数改为正文 + 文件分开统计。
- **正文不再被文件行挤掉**：单轮结果最多 8 段，多段工具步骤产生的重复文件行会把正文挤出列表；现在正文优先、重复文件行去重。
- **最新一轮不再"晚半拍"**：已落盘会话的解析缓存从 10 分钟收紧到 30 秒（与索引 TTL 一致），刚结束的一轮不会因为旧缓存而在全局搜索里缺席。
- **结果与统计更清楚**：统计行把"结果数量"与"索引规模 / 命中范围 / 筛选窗口"分成两组（分隔线 + 不同字重）；全局页的提问行标「提问」，段落与文件行标「回复 · 第 N 段 / 回复 · 文件」，与面板一致。
- **缓存命中常显**：统计行固定显示 `缓存 37/37`，不用开调试开关也能确认磁盘缓存是否生效。
- **响应缓存键改为单调 `buildId`**：重建一次就换一个更大的编号，避免同一毫秒内的重建误命中旧结果。

## 1.2.7

- **进行中的新对话也能搜到**：建立索引时除了磁盘上的会话记录，还会纳入"已在进行、尚未落盘"的实时会话；新建对话后直接搜即可，不必等它保存或手动刷新索引。
- **折叠内容里的结果可以跳过去**：目标行位于折叠块内时，会先展开再定位并高亮，避免"有结果、点了没反应"。
- **筛选条件改没改一眼可见**：改过的日期或轮次值会变蓝，并在「筛选」旁显示「已自定义」；重置按钮只有在该窗口被改动后才可点击，否则置灰。
- **会话搜索的筛选不再多一层摘要**：直接显示可编辑的日期与轮次，去掉上方那条重复的"11-01 ~ 11-18 · 最近 30 轮"。
- **搜索框与宿主一致**：直接照搬宿主搜索框的实现——`.5px` 的 `border-l3` 发丝线、12px 圆角、hover 加深、聚焦用 `state-business-primary` 蓝（此前误用 `brand-primary`，在右侧栏里取不到值，所以一直是黑边）。
- **结果整行可点**：没有子段落的问题结果不再只能点末尾的「↗ 跳转」，点击整行即跳转；有子段落的结果仍点行首展开。
- **跳转图标常显**：换成曲线箭头 SVG（跟随文字颜色），不再只在 hover 时出现；会话面板里已选中的段落不再显示该图标（它已无法再跳转），全局页保留。
- **刷新索引有明确状态**：点击后按钮变为「转圈 + 正在刷新索引」并置灰，与其它操作按钮同行对齐、无额外边框；完成后恢复文案与可点击。刷新通常瞬时完成，进度条暂不显示（代码保留，待语料变大再启用）。
- **索引进度按会话更新**：完成数量从"每 8 个会话跳一次"改为"每完成一个会话就 +1"。
- **快捷键不再"自己和自己抢"**（修复）：插件重复加载时，旧实例的注册曾被当成"被其它插件占用"，于是自动改绑 `Ctrl+Alt+1`，出现 `Q` 和 `1` 都能打开、还提示被占用的怪象。现在只把**其它命令**视为占用；无论如何都不再换键，只提示占用者是谁。

## 1.2.6

- **全局搜索页更简洁**：去除不必要的提示文案，优化已有提示文案内容；移除了多余的「搜索」按钮，输入即搜、回车重跑
- **建立索引时显示进度**：建立索引显示完成数量（N/M 个会话）和进度条，完成后恢复搜索框。
- **刷新索引不再打断阅读**：进度显示在页面标题右侧（带会话计数），已有结果保持可读、可滚动；刷新完成后自动用当前关键词重跑。
- **快捷键增加占用提示**：全局搜索默认 Ctrl/Cmd+Alt+Q；若该键已被其它插件占用，本插件不会自动换键，提示被哪个命令占用、原始按键是什么，可在 设置 → 通用设置 → 快捷键 里自行重新绑定。
- **名称与市场信息统一**：插件卡片名称统一为「会话搜索」，简介覆盖 全局 / 检索 / 筛选 / 过滤 / 段落 / 文件名 等检索词。

## 1.2.5

- **右侧边栏开始页有了检索入口**：注册时附带一个 `guide` 胶囊（order 30，标题「会话搜索」+ 一行说明 + 放大镜图标），宿主开始页与 Better Sidebar 的 guide catalog 都会列出它，点击直接打开检索页签。
- **输入关键词不再让对话区自己滚动**：会话内检索取消"一输入就加载全部历史"，滚动位置保持在原处；只有当点击的结果尚未加载时，才按需分页到那一段，并在顶部显示「正在加载到该段落 · 第 N 页」。
- **跳转落点更稳**：长距离跳转改为瞬时滚动（避免平滑动画被宿主回流打断）；跳转后 3 秒内多次校验落点并即时纠偏；自动在多个滚动容器里挑选真正能滚动的那个（宿主的会话根与 `[data-conversation-scroll]` 不是同一个）。
- **蓝条会跟随布局变化**：隐藏左侧边栏、开合右侧面板、浏览器缩放时，落点蓝条用 `ResizeObserver` + `visualViewport` 重新测量位置，不再停在旧坐标。
- **全局搜索换键**：默认从 `Ctrl/Cmd+Shift+F` 改为 **`Ctrl/Cmd+Alt+Q`**——`Ctrl+Shift+F` 是输入法简繁切换，`Ctrl+Alt+F` 与另一个插件的分叉会话冲突；`Ctrl/Cmd+F` 与会话内面板不变。
- **快捷键冲突提示**：启动时用 `shortcuts.describeBinding()` 检查默认键是否已被其它命令占用，冲突时在面板顶部提示「快捷键 … 已被其它命令占用（…），可能不会触发」，不再表现为"按了没反应"。
- **不再接管 Esc**：右侧边栏所有页签统一由宿主的 `Ctrl+W` 关闭（提示文案也由宿主生成），插件不再拦截 Esc，交还给宿主。
- **DSH 0.2.2-rc.3 兼容性复核**：逐个核对插件依赖的宿主服务、槽位、DOM 锚点与快捷键白名单，全部仍在且签名未变（明细见 `.notes/DEVELOPMENT-LOG.md`）；`engines.dsh` 维持 `>=0.2.0-rc.1`（预检对预发布版本生效，无需抬高门槛）。

## 1.2.4

- **日期范围会自己走到今天**：默认窗口（最近 14 天 / 每会话 30 轮）现在带一个「滚动」标记，隔天打开会按经过的天数整体前移，不会再停留在上次保存的那一天；手动改过日期或轮次后标记自动关闭，窗口固定在你选的范围（点「重置」恢复滚动）。
- 旧版本的 `filters.json` 会被识别：跨度正好 14 天、结束日期已过期的窗口按滚动窗口处理，一次性迁移到当前日期。

## 1.2.3

- **简介按「全局搜索 + 会话搜索」重写**：明确两个入口，覆盖搜索 / 检索 / 会话 / 聊天记录 / 文件名 / 日期范围 / 轮次 / 筛选 / 过滤 / 段落 / 高亮 / 跳转 等常用检索词，便于在插件市场里被找到；npm `meta.title`、`meta.description` 与两份 README 首段同步。

## 1.2.2

- 简介重写（该版本未发布，内容已并入 1.2.3）。

## 1.2.1

- **轮次与段落编号统一**：全局检索的「第 N 轮」改用 DSH 自己的 Turn 号（`turn/start` 的 `data.turn`），与会话内面板读取的 `location.turn.turn` 同源；同一 Turn 内的多条用户消息（steering）合并为一条问题，不再让后续轮次整体错位；没有用户消息的 Turn 也可检索。
- **段落编号跨消息连续**：一个 Turn 内所有回复消息的段落按顺序连续编号，会话内面板同步累计，全局与会话内对同一段落显示同一个「第 M 段」；没有 `turn/start` 的旧日志仍按用户消息序号编号。
- **段落编号不再把「文件行」算作一段**（全局与会话内差 1 的根因）：Host 会给每个只有工具调用的步骤补一行文件段落，而面板每条消息只补一行，于是同一段落在两处差 1；现在两侧都不给文件行编号（`index: 0`，界面显示「文件」），文本段落号完全一致。
- **落点改为「对话区左侧蓝色竖条」**：位置取目标段落的 Range 矩形（拿不到时退化为整条消息），长度随段落高度、随滚动与窗口变化实时跟随，先定位再显示；不再给段落块加底色——块内高亮在含 emoji、表格、代码块的段落上匹配不稳，观感忽有忽无。
- **两个列表都记住最后点开的那一行**：全局页的段落行与会话内面板的结果行共用同一套「已选中」样式（淡蓝底 + 品牌色左边条 + 品牌色边框）；全局跳转镜像到面板时，面板也会标出落点那一行，返回时一眼看出刚才去了哪里。
- **落点居中会自我校正**：平滑滚动结束后（打开面板会让中栏重新排版）再按段落矩形校正一次残差，避免"跳过去了但没在中间"。
- **滚动即交还控制权**：跳转后的 4 次重放原本会在 120/400/900/1500ms 继续重画锚点并校正位置，读者一旦开始滚动就会感到"高亮和蓝条慢半拍"；现在 `wheel` / `touchmove` / `keydown` 一出现就取消后续重放，蓝条只做位置跟随，不再重新生成。
- **「检索中…」对齐**：加载态改为一行 flex（转圈与文案同一光学中线），不再出现图标偏高、文字偏下的错位。
- **跳转镜像带上窗口**：全局跳转把当前筛选窗口一并交给会话内面板，镜像检索用同一窗口，避免"两处结果对不上"。
- **高亮不再越界**：无 Custom Highlight API 时的兜底覆盖层按对话滚动容器与输入框底座（`[data-composer-seat]`）裁剪，越界隐藏、部分可见裁切；滚动/尺寸变化用 ResizeObserver 重算，启动时清理历史遗留层。内容滚到输入框下方时不再有浮框。
- **从全局跳转后面板更可靠地打开**：改成"会话进入 open 后再开一次 + 最长 10 秒重试"，面板挂载后才确认成功（新增无渲染 `PanelOpener` seat），跨会话切换时不再偶发"面板没出来"。
- **性能基线埋点**：每次检索的响应都带 `stats.buildMs`（索引构建耗时）、`stats.matchMs`（纯匹配耗时）、`stats.tookMs`（总耗时）与 `indexAgeMs`；客户端记录 `jumpMs`（点击→落点可见）。开启 `__dshChatSearchDebug` 后，全局统计行会直接显示 `build / match / jump` 三个数字，`__dshChatSearchProbe()` 也会返回 `jumpMs`。
- **Ctrl/Cmd+F 真正进入快捷键系统**：之前给 `web:*` 也声明了 `primary+KeyF`，但宿主注册器在存储前会校验所有平台，Web 端不在白名单里就整条命令抛错——桌面端因此一起没注册上，只剩页面监听。现在只在桌面声明默认键，Web 由页面自己监听；注册失败降为调试日志，不再刷错误。
- **全局检索有了快捷键**：`Ctrl/Cmd+Shift+F` 直接切到全局搜索页（`conversation-search.global`，同样进快捷键设置、可改键）；页面级监听兜底 Web 运行时。
- **Esc 关闭会话内检索面板**：在面板里按 Esc 通过标签页自身的关闭路径收起面板（原有"Esc 清空关键词"的行为被替换）。
- **简介重写，便于在市场里被搜到**：简介改为「全局会话搜索与筛选」，覆盖搜索 / 全局 / 会话 / 聊天记录 / 筛选 / 过滤 / 日期 / 轮次 / 段落 / 文件名 / 高亮 / 跳转 等常用词；npm `meta.title` 与 README 首段同步。目录条目（`data/plugins/…yml`）的 zh/en 描述需随一次 PR 更新后生效。
- 测试：Host 侧新增 Turn 编号/同轮多提问/无提问轮次用例；会话内新增跨消息段落编号、跳转载荷（段落锚点与筛选窗口）、面板补开 seat 用例。

## 1.1.1

- 维护性发版：更新仓库元数据与文档链接，功能无变化。

## 1.1.0

- **右侧检索面板更可靠地打开**：切会话后侧栏还在挂载时会重试（6 次、间隔 180ms），不再偶尔"点了但面板没出来"。
- **跳转高亮不再残留**：每次新的打开都先清掉上一处标记；兜底覆盖层改用文档级滚动监听（捕获），滚动容器被替换也不会冻在旧坐标。
- **点击即有反馈**：点结果的那一行立刻在原地转圈（段落/问题/会话行都支持），同时屏幕中上方出现等待胶囊——不再出现"点了没反应、等一会儿才跳"的错觉。
- **层次更明显**：会话块加阴影与边框，问题行用中性灰底，段落行白底 + 边框，悬停时边框与底色一起变；三层在浅色与深色主题下都能一眼分开。
- **全局跳转会同步到会话内面板**：点开全局结果的段落或问题后，右侧检索面板自动带上同一个关键词、同一份筛选窗口和对应的检索范围，并落在同一位置——两个入口之后的交互一致。
- 会话内面板新增「检索范围」开关：全部（问题 + 段落）/ 仅问题 / 仅段落；全局的 5 档范围会映射到这三档（会话标题只在全局页检索）。
- 由跳转镜像触发的检索不再自动翻页补历史（跳转本身已加载到目标），避免一次点击引发大量历史请求。
- **关键词高亮改为琥珀色**：结果列表与内容区使用同一种颜色，与蓝灰色的会话/问题/段落底色明确区分；不再有淡入动画。
- **高亮稳定性**：跳转后的重放只在前一次 Range 已经失效（被重渲染替换）时才重画，也不再重复滚动——消除"高亮闪一下"和页面回弹。
- **交互区分**：会话/问题行只负责展开收起（左侧 ▾），段落行负责跳转（悬停出现 ↗）；问题没有段落可展开时显示独立的「↗ 跳转」按钮；结果上方新增一行图例，不读文档也知道两种手势。
- **层次与可点性**：会话块、问题行、段落行采用三级底色；段落行带边框，悬停时边框与底色一起变化，明示可点击。会话内面板的结果行也加了悬停底色与 ↗。
- **跳转提示改为常驻顶部胶囊**：每次点击都会立刻出现（不再"有时有、有时没有"），文案改成「正在跳到第 N 轮…」+ 会话标题；不遮挡、不拦截点击，落地即消失。
- **加载动画修正**：转圈改为内联 SVG（不再依赖 CSS 边框与 `color-mix`，任何构建都能显示）；「正在重建索引…」改为与跳转同一位置的顶部胶囊。
- **等待态统一**：全局检索中、重建索引中、会话内补历史都带转圈动画与对应文案，与"卡住/无响应"区分开。
- **性能**：
  - 语料重建的并发从 4 提到 8，冷启动更快；
  - 已解析的存储会话在 10 分钟内复用，流式回复触发的重建不再重读全部日志；
  - 相同检索（同关键词/范围/窗口/索引版本）在 60 秒内直接复用结果，响应里带 `stats.cached`；
  - 打开全局页时后台预热索引，首次检索不再承担建索引的等待；
  - 跳转在打开会话的瞬间就请求目标历史，前 3 次轮询缩短到 60ms。
- 文档：安装说明改为通用写法——应用内「插件 → 添加插件」优先，命令行用 `dsh plugin add dsh-chat-search`。
- 界面角标与 manifest 版本同步为 `1.1.0`。

## 1.0.1

- 文档：README 的两张截图改用 raw 绝对地址，npm 包页面也能正常显示（包内仍不含 `docs/`，安装体积不变）。
- 界面角标与 manifest 版本同步为 `1.0.1`。

## 1.0.0

首个公开版本。

- 会话内右侧栏检索（`Ctrl/Cmd+F`）与左栏**全局检索**整页，覆盖所有已存储会话。
- 结果按**会话 → 问题 → 段落**三层展开；文件名（附件、工具调用路径、`apply_patch` 头）可单独命中。
- 5 档范围：会话+问题+段落（默认）、会话+问题、仅会话、仅问题、仅段落。
- 筛选窗口：日期范围（默认最近 14 天）与每会话最近 N 轮（默认 30），留空即不限；
  保存在 `plugin-data/conversation-search/filters.json`。
- 跳转：打开会话、补齐缺失历史、按 seq/锚点+轮次解析，再用原生 `::highlight()` 标出命中词并保持高亮。
- 最近查询保存在 `plugin-data/conversation-search/recent.json`。
- Host 接口 `POST /conversation-search/api`，无浏览器凭据返回 401。
- 中英双语、明暗主题；两套无第三方依赖的无头测试。
