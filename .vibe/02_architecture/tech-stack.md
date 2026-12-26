# 技术栈与依赖清单

## 核心环境

- **语言**：JavaScript（ESM；Node Host + 浏览器客户端）
- **框架**：DSH 插件 API（`slots`、`locale`、`shortcuts`、`webServer`、`sessionQuery`、`uiWorkspace` 等）；客户端使用 DSH 提供的 React 运行时与 `h(...)`
- **运行环境**：Node.js ≥20（本轮迁移实测 v24.19.0）；DSH ≥0.2.0-rc.1（README 记录验证于 0.3.0-rc.1）；Windows 迁移环境 10.0.26300
- **包管理器**：npm（本轮环境 11.17.0）；无构建步骤
- **版本**：`dsh-chat-search` 1.3.3（1.4.0 待发布，发版暂停）

## 依赖清单

| 包名 | 版本 | 用途 | 是否可替换 |
|------|------|------|-----------|
| （无第三方 npm 依赖） | — | package.json 未声明 dependencies/devDependencies；运行时能力由 DSH 提供 | 不适用 |
| DeepSeek Harness 宿主 API | `>=0.2.0-rc.1` | slots、shortcuts、webServer、sessionQuery、uiWorkspace、locale、主题 token | 否（插件的宿主） |
| Node.js 标准库 | ≥20 | Host 运行、文件读写、HTTP 路由 | 否（运行时） |
| 浏览器 DOM / Custom Highlight API | 宿主提供 | 搜索 UI、跳转锚点、文本高亮（无 API 时用几何覆盖层兜底） | 否（宿主） |

## 禁止引入

- 未经用户批准不得新增 npm 依赖、构建工具、数据库或服务进程；当前是零依赖 DSH 插件。
- 不得引入外部网络访问/遥测；插件唯一的 HTTP 请求是浏览器 → 同源 `/conversation-search/api`。
- 不要把浏览器内私有锚点 (`data-chat-node-key`、`data-chat-flow` 等) 当成稳定公开 API；升级 DSH 后按兼容性重新验证。
- 不改动 DSH 宿主代码绕过鉴权或事件循环边界。

## 关键配置路径

| 配置项 | 路径 | 说明 |
|--------|------|------|
| 包与脚本 | `package.json` | 包名、版本、`main`、`dsh` 兼容范围、`npm run check` / `npm test` |
| Bundle 补丁 | `cordis.patch.yml` | 插件 bundle 的 id / name 映射 |
| 本地化 | `locale/zh.json`、`locale/en.json` | 插件页与摘要文案 |
| 近期搜索 | `~/.dsh/conversation-search/recent.json` | 最近 8 条，可清空 |
| 筛选窗口 | `~/.dsh/conversation-search/filters.json` | 最近 14 天 / 每会话 30 轮默认值及其持久化 |
| 索引缓存 | `~/.dsh/conversation-search/index/v1/*.json` + `meta.json` | 按会话的解析缓存与构建信息 |
| SYS-CODE 入口 | `.vibe/00_PROJECT.md` | 新 AI 必读 |
| 历史旧台账 | `.notes/manage/` | Git 忽略、仅本地历史；不作为当前 SYS-CODE 编号源 |
| 迁移报告 | `docs/T001_SYS-CODE迁移报告.md` | 本次迁移的计数、来源与未还原信息 |

## AI 平台兼容性

| 平台 | 初始化支持 | 文件读写支持 | 备注 |
|------|-----------|------------|------|
| DeepSeek Harness（DSH）桌面 / Web | ✅ | ✅ | 目标宿主；README 记录验证于 0.3.0-rc.1，支持 ≥0.2.0-rc.1 |
| DeepSeek Harness 作为插件市场发布目标 | ✅ | ✅ | 包内 `files` 仅发布运行文件与部分 docs，不发布 `.vibe` / `.notes` |
| 豆包（工作任务）/ WorkBuddy / 网页版 AI | 未验证 | 未验证 | 可读本仓库，但不是本插件的运行宿主 |

<!-- structure-sig: 8876442FC9B0 -->
