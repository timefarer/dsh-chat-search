# 项目长期记忆

## 项目背景与目标

dsh-chat-search（界面名：会话搜索）是 DeepSeek Harness（DSH）的本地搜索插件。用户在 DSH 的全部会话或当前会话里找过去的讨论、决定和文件路径；结果按「会话 → 问题 → 段落」展开，点击可跳到原文并高亮。包名 `dsh-chat-search`，宿主行 id 仍是 `conversation-search`。仓库：https://github.com/timefarer/dsh-chat-search 。

项目从 1.0.0 起已发布到 1.3.3；1.4.0 内容已在 main，但**发版暂停**。2026-12-27 按用户要求迁移到 SYS-CODE `.vibe/` 体系；旧 `.notes/manage/` 三件套（需求/缺陷/任务）保留为本地历史，不再作为当前入口。

## 关键上下文

- 代码结构是单 package（`package.json`，`"type":"module"`）+ Host `index.js` + Web 客户端 `client.js` + 测试 `test/host.mjs`、`test/client.mjs`。无构建步骤，无第三方 npm 依赖。
- 宿主技能（DSH）：`ctx.get('webServer')` 注册 `/conversation-search/api`；`sessionQuery` 读取会话；客户端用 `slots`/`locale` 注入 UI，右侧面板用 `sidebarRightTabs` + `sidebar.right.pane.tab`。客户端依赖 DSH 的私有 DOM 锚点（`data-chat-node-key`、`data-chat-flow`、`[data-conversation-scroll]` 等），DSH 升级可能破坏。
- README 声明：DSH ≥0.2.0-rc.1，曾在 0.3.0-rc.1 验证；本轮迁移环境为 Windows 10.0.26300、Node.js v24.19.0、npm 11.17.0。
- 用户现场数据：`~/.dsh/conversation-search/recent.json`（最近 8 条）、`filters.json`（窗口）、`index/v1/*.json`（会话缓存）、`index/meta.json`（buildId/buildMs/live 计数）。
- 运行时权限/数据保存在本机，不上传。README 解释市场把「会联网」标成静态扫描的误报：唯一 fetch 是同源回环插件路由。
- **B050 的关键历史证据**（2026-12-27 01:20）：Host 日志出现 `17:20:10.022→17:20:31.433 loop-lag ms=21312 cpu=26703`；21.3 秒内没有 `ensure-start`/`search-arrive`/`rebuild-start` 任何插件入口，之后 17:20:31.440 才 ensure-start，17:20:33.958「方案」搜索到 Host 后 6ms 返回。前期实际修复尝试见 `04_defects/bug_list.md` B050。
- 这不是第一次修「检索中…」：旧 B038、B043–B049 都是同症状的不同尝试；用户明确不希望再盲目重复。Debug 时必须先读 bug_list 与 debug_sessions。
- 1.4.0 版本还在待发布状态；发版任务暂停，不要因文档迁移自行恢复或改版本号。
- 旧内部台账里 T-1.4.0-xx / T-1.5.0-xx 已完成/待发布记录很多；SYS-CODE 的 T001–T008 是本次重新分配的编号，不是旧编号的机械对应。详细映射见迁移报告。
- 2026-12-27 已完成的 SYS-CODE 迁移只改文档（`.vibe`、docs 清单/报告），未改 `index.js`/`client.js`/`test`/`package.json`，未修 B050、未实现 R081。
- 上一轮业务提交：`f684c96`（listSessions 缓存/seq/readEvents/building 提前返回）、`1f03f04`（IME + 先响应后写盘）、`bf17098`（build 中先响应）等；main 本地曾 ahead 1，GitHub 当时网络不稳定，推送状态需先查 `git status`。

## 重要约定与边界

- **复现路径**：必须用「左侧菜单 → 全局搜索」返回；**禁止用 Ctrl+Alt+Q 快捷键代替**（用户明确要求）。测试时不要用 CUA 快速操作制造不真实的时间证据。
- **不要用隐藏加载提示当修复**：loading 只是症状，先找根因；用户能看到「时间比正常不同」。
- **Debug 红线**：连败两次必须停下汇报困惑点、已排除方向与新思路；不得试第三轮盲改。
- **迁移/冻结边界**：用户要求先迁移、后停下；迁移期间不要改动业务代码或假装修复 B050。
- **Release 冻结**：1.4.0 发版保持暂停；版本号仍 1.3.3；不自行恢复发版。
- **依赖纪律**：无第三方依赖、无构建步骤；未获批准不引入 npm 包、数据库或后台服务。网络只能同源回环。
- **公开/内部边界**：`docs/KNOWN-ISSUES.md` 是对外限制（不带内部编号）；`.vibe` 和旧 `.notes` 是内部记录，旧 `.notes` Git 忽略。
- **文档纪律**：每次实质变化同步 `07_changelog.md` 与 PRD/任务/缺陷等对应文件；本轮迁移的状态词是「待确认」，不要把旧状态直接当确认。
- **编号**：SYS-CODE 的 R/B/T 用三位编号（R001、B050、T002）；旧 `.notes` 的 R1/B1/T-1.4.0-xx 仅作历史来源。
- **UI/主题**：只用 DSH 语义 token（`--dsw-alias-*` / `--dsw-specific-*`）；蓝色只留给会话搜索面板↔落地段落的对应，全局搜索不使用蓝色选中。

## 已知技术债

- Host 没有独立 worker：索引维护、搜索路由和 DSH 其它 Host 工作共享同一事件循环；B050 的阻塞边界尚未解决。
- `client.js` 约 6000 行、`index.js` 约 1700 行，单文件很大；迁移/重构风险高。
- 测试是无头定制运行时，不直接驱动真实 DSH/Electron 全链路；最终仍需实机复验。
- 依赖 DSH 私有 DOM 锚点及内部 slot/服务，升级兼容风险。
- `listSessions()` 现在只在初次构建与手动刷新时枚举（为避开主线程阻塞）；纯持久化的新会话可能要等「刷新索引」才出现。
- 历史文档里多次修复记录分散在 `.notes` 与 CHANGELOG，已用 SYS-CODE 重新收敛；旧台账仍有旧数字与旧计划，勿当当前事实。
- 查询只有中文子串匹配，无 FTS/正则；索引上限 400 会话/800 万字符，响应上限 30 会话/12 问题/8 段落；这些都是已知产品限制。

## 未解决的疑问

- [ ] B050 剩余阻塞的准确调用栈在 DSH Host 的哪个函数（会话加载？loadThrough？其它插件？）——待 CPU 采样/入口时间戳验证。
- [ ] 若确认在 DSH 会话加载：走 DSH 侧优化，还是把全局搜索索引/查询迁到独立 worker？两者的实现代价需用户确认。
- [ ] R081「返回全局时中断定位/跳转」的实现范围（是否仅遮罩/清 pendingJumps，是否要取消 loadThrough/继续加载）待开工时确认。
- [ ] 1.4.0 何时恢复发布；发布前是否要补 B050 的说明与回归。
- [ ] 历史上旧 B001–B049 的缺失字段（复现步骤、日期、严重程度、已尝试无效方案等）已按「未留存记录」标注；是否能从旧对话/日志补全，未查证。
