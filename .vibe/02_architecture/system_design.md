# 系统架构与框架

## 架构图

```mermaid
flowchart LR
  subgraph B["DSH Web 客户端（client.js）"]
    GP["GlobalSearchPage<br/>全局搜索页"]
    SP["SearchPanel<br/>会话内搜索面板"]
    JU["JumpRunner / OpeningWatcher / PanelOpener<br/>跳转、等待状态与定位"]
    UI["DSH slots / shortcuts / locale<br/>由宿主提供"]
  end

  subgraph H["DSH Host（index.js，Node.js ESM）"]
    API["POST /conversation-search/api<br/>webServer 前缀路由"]
    Q["会话语料检索<br/>索引在内存"]
    IDX["createIndex + rebuild<br/>TTL、增量解析、磁盘缓存"]
    DATA["recent.json / filters.json<br/>index/v1/*.json"]
    SVC["sessionQuery / sessions<br/>读取会话与 live 事件"]
  end

  GP -->|search / status / filters / recent 等 JSON| API
  SP -->|search / filters| API
  API --> Q
  Q --> IDX
  IDX --> SVC
  IDX --> DATA
  API --> DATA
  GP -->|点击结果 openTarget| JU
  JU -->|uiWorkspace.openSession / loadThrough / requestPanelSearch| B
  JU --> SP
  UI --> GP
  UI --> SP
```

## 目录结构说明

```text
dsh-chat-search/
├── package.json              # 插件包入口、版本、DSH 兼容范围、npm 脚本
├── index.js                  # Host 插件：HTTP API、索引、缓存、设置读写
├── client.js                 # Web 客户端：slots 注册、搜索 UI、跳转、高亮、样式
├── cordis.patch.yml          # DSH bundle 补丁清单
├── locale/                   # 插件页与设置摘要的 zh/en 文案
├── test/                     # 零依赖无头测试：host.mjs、client.mjs
├── docs/                     # 对外文档、截图、AI 模型清单、本次迁移报告
├── .vibe/                    # SYS-CODE 协作文档（不参与打包）
└── .notes/                   # 旧内部台账（Git 忽略，仅本地历史；不是运行时代码）
```

## 核心模块职责

- **Host 插件入口**（`index.js`）：导出 `inject = ['webServer', 'sessionQuery']` 与 `apply(ctx)`；向 `webServer` 注册 `/conversation-search/api` 的 prefix 路由，处理 `search`、`status`、`warm`、`options`、`recent`、`clear-recent`、`filters`。
- **语料索引**（`index.js` 的 `createIndex` / `rebuild` / `parseSession`）：
  - 通过 `sessionQuery.listSessions()`、`sessions.list()`、`sessionQuery.observeSession()` / `readSession()` 获取会话；
  - 以 Turn 为问题单位，折叠出会话标题、问题、段落和文件行；
  - live 会话以 `session.seq` 判断变更，解析时优先 `readEvents()`，失败回退 `snapshotEvents()`；
  - 内存索引之外，按会话写 `index/v1/*.json` 磁盘缓存（文件 size/mtime 签名复用）；维护器周期运行（30s TTL，最小 2.5s 间隔），并受 `includeSubagents`、会话/字符/事件预算约束。
- **检索与响应**（`index.js`）：按 `scope` 五档、日期/轮次筛选和 paragraph 上限折叠结果；有同条件 120s 结果缓存；结果带 `stats`、覆盖率；搜索不会主动触发重建（仅冷启动/手动刷新才 `ensure` 等待）。
- **历史与筛选存储**（`index.js`）：`recent.json`（最多 8 条，可清空）、`filters.json`（相对/自定义窗口），位于 DSH profile 数据目录的 `conversation-search/` 下。
- **Web 客户端**（`client.js`）：
  - 注册 `conversation.session.header.utilities`（放大镜按钮、JumpRunner、OpeningWatcher、PanelOpener）；
  - 注册 `sidebar.panellist`（左栏入口）、`main`（全局搜索页）；
  - 注册右侧栏 `sidebar.right.pane.tab` / `.title`（会话内搜索面板），并注册 `shortcuts`、`plugins.bundle.config` 设置块；
  - 用宿主提供的 React 运行时和 `h(...)` 组件构造界面，插件内注入 CSS（主题 token `--dsw-alias-*`）、高亮层、跳转蒙版与键盘操作。
- **客户端检索/跳转**：
  - `GlobalSearchPage` 通过 `postGlobal` 调用同源 API；320ms 防抖、90s 看门狗、500ms 后才显示「检索中…」；
  - 点击结果 → `openSearchTarget` 记 `pendingJumps`，经 DSH `uiWorkspace.openSession` 打开会话；`JumpRunner` 解析 seq/文本锚点、`loadThrough(seq)` 补历史，落到段落；`requestPanelSearch` 镜像同一查询/筛选到右侧面板；
  - 跳到目标后以原生 `::highlight()` 优先，否则几何覆盖层兜底；`OpeningWatcher`/`PanelOpener` 负责跨页接力与面板自动补开。
- **测试**（`test/host.mjs`、`test/client.mjs`）：零依赖 Node 测试。host 用合成会话与 HTTP 路由断言搜索/缓存/重建；client 用极简 React 运行时断言注册、UI 树、跳转载荷、筛选与快捷键。

## 数据流

```text
用户输入查询 → GlobalSearchPage/SearchPanel 去抖 → POST /conversation-search/api（action=search）
  → Host 取内存语料（无则 ensure 冷启动构建）→ searchCorpus → JSON 结果
  → 客户端树形渲染 → 用户点结果
  → openSearchTarget（pendingJumps + openSession + 预取 loadThrough）
  → DSH 会话与会话面板加载 → JumpRunner 落地 → 高亮/蓝条
```

索引维护流：

```text
Host 启动 1.5s 后 warm → 维护器每 15s 轻量检查（30s TTL）
  → ensure：若已有构建直接复用；检测 live.seq / 记录缓存；必要时 rebuild
  → rebuild：复用 listSessions 记录（仅首次与手动刷新重新枚举）→ scanSessionFiles
  → 批量解析/复用缓存 → 写入内存 cache、buildId、meta 与 index/v1/*.json
```

## 外部依赖与工具

| 依赖/工具 | 用途 | 版本 | 文档地址 |
|-----------|------|------|---------|
| DeepSeek Harness（DSH） | 宿主：注入 slots/locale/shortcuts、webServer、sessionQuery、uiWorkspace；提供 React 运行时与主题 token | 验证过 0.3.0-rc.1；要求 ≥0.2.0-rc.1 | - |
| Node.js | Host 运行时（ESM） | package 要求 ≥20；本轮环境 v24.19.0 | - |
| npm | 运行 `check` / `test` 脚本 | 本轮环境 11.17.0 | - |
| 浏览器 DOM / Custom Highlight API | 跳转定位、高亮；不支持时几何覆盖层兜底 | 宿主 Electron/Chromium 提供 | - |

> 无第三方 npm 依赖；没有数据库、构建工具或外部网络调用。唯一 HTTP 调用为浏览器 → 同源 `/conversation-search/api`（回环、需凭据）。

## 关键边界与不变量

- **本地优先**：数据只在本机读写（`~/.dsh/conversation-search/`），不上传；搜索同源请求受宿主鉴权。
- **单进程事件循环**：Host 的索引维护与 DSH 的会话切换都运行在同一个 DSH Host 事件循环里。2026-12-27 的 B050 日志显示，跳转会话后出现 21.3s 主线程阻塞，期间没有插件的 `ensure` / 搜索 / 重建入口日志；这是当前未决的阻塞边界。
- **索引缓存**：周期维护复用上次 `listSessions()` 的会话清单；只有初次构建与手动「刷新索引」才重新枚举磁盘会话。新 live 会话仍通过 live 列表纳入；纯持久化会话的新增要等刷新（B049 迁移备注）。
- **浏览器锚点是私有约定**：依赖 `data-chat-node-key`、`data-chat-flow`、`[data-conversation-scroll]` 等 DSH DOM 锚点；DSH 升级可能改变它们。
- **预算**：400 会话 / 800 万字符 / 单会话 3 万事件；单次响应 30 会话 / 12 问题 / 8 段落 / 150 字片段；覆盖率随 `stats.coverage` 返回。

<!-- structure-sig: 8876442FC9B0 -->
