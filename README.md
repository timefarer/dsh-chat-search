# dsh-chat-search

[![ci](https://github.com/timefarer/dsh-chat-search/actions/workflows/ci.yml/badge.svg)](https://github.com/timefarer/dsh-chat-search/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

简体中文 | [English](README.en.md)

**DeepSeek Harness（`dsh`）的搜索插件**：在全部会话或当前会话里找聊天记录。问题、段落、文件名都能搜，
点结果直接跳到原文并高亮；结果按「会话 → 问题 → 段落」展开。

默认只看最近 14 天、每个会话最近 30 轮；可在 `插件 → 会话搜索 → 设置` 中调整，或把任一项设为不限。

> 状态：1.4.1，已在 DSH 0.4.0-rc.1 上验证；支持 DSH 0.2.0-rc.1 至 0.4.x（`>=0.2.0-rc.1 <0.5.0-0`）。
> 插件使用少量未公开的 DOM 锚点与客户端服务，DSH 升级后可能失效，我们会尽快跟进。

## 哪里能用

- **会话内搜索**：对话标题栏右侧的放大镜，或 `Ctrl/Cmd+Alt+K`；结果显示在右侧栏。
- **全局搜索**：左栏「全局搜索」，或 `Ctrl/Cmd+Alt+Q`；结果显示在左侧，点一条即可打开对应会话。

快捷键都能在 `设置 → 通用设置 → 快捷键` 中修改。默认键不再是 `Ctrl/Cmd+F`；开启「Ctrl/Cmd+F 场景兼容」后，Ctrl/Cmd+F 按焦点分工：焦点在代码/纯文本预览内时查找文件内容；在聊天等区域时打开会话搜索。其他插件占用的场景不受此开关控制。

## 界面示例

**全局搜索：一次搜全部会话。** 可选 5 档搜索范围，按时间范围和每会话轮次筛选；结果按「会话 → 问题 → 段落」展开，命中词高亮。

![全局搜索示例：搜索“会话搜索”，结果按会话、问题、段落展开](https://raw.githubusercontent.com/timefarer/dsh-chat-search/main/docs/shot-global.zh.png)

**会话内搜索：在当前对话里搜。** 右侧栏按轮次分组，每条结果标出角色（提问 / 回复）、段落位置和命中次数；也可只看问题或段落。

![会话搜索示例：当前对话中的命中结果](https://raw.githubusercontent.com/timefarer/dsh-chat-search/main/docs/shot-panel.zh.png)


## 能做什么

- **正文和文件名都能搜**：附件名、工具参数里的路径、`apply_patch` 改过的文件都会进索引；文件名命中单独成行。
- **两个入口**：当前会话（右侧栏）和全部会话（整页），搜索逻辑一致。
- **5 档范围**：会话 + 问题 + 段落（默认）、会话 + 问题、仅会话、仅问题、仅段落。
- **筛选窗口**：默认「最近 14 天」与「每会话最近 30 轮」；可选「不限」或「自定义」。自定义范围可把结束日期设为「至今」；固定结束日已经早于今天时会提示，并给「改为今天」。
- **可读的结果**：每轮先显示提问，下面列出命中的回复段落；一次点击就定位到原文，命中词高亮。同一段有多个命中时，可以直接点击结果片段里具体的那一处，跳转后选中的命中显示为蓝色，其余保持黄色。结果片段以纯文本展示，会去掉标题、列表、代码块和加粗等 Markdown 标记，代码与列表文字仍可搜索和阅读。
- **跳转可靠**：界面里尚未加载的历史会按需补上；一次点击最多发 3 次请求，失败会给出提示，不会反复重试。
- **中英双语**，跟随宿主语言；明暗主题自适应。

## 安装

**应用内安装（推荐）**

DSH → **插件** → **添加插件** → 搜索 `dsh-chat-search` → **安装**。

**命令行安装**

```sh
dsh plugin add dsh-chat-search
```

装到指定 profile（桌面端是 `desktop`，`dsh web` 是 `web`）：

```sh
dsh plugin --profile desktop add dsh-chat-search
```

**从源码安装（开发用）**

```sh
dsh plugin add link:<本目录路径>
```

> 安装后要**完全退出并重新打开 DSH**：Host 部分只在进程启动时加载一次；刷新页面不够。

## 插件设置

在 `插件 → 会话搜索 → 设置` 中可以直接改（`概述` 标签页展示两个入口的示例图和说明）：

| 设置 | 默认 | 作用 |
|---|---|---|
| 默认时间范围 | 最近 14 天 | 新会用这个窗口；可选 7 / 14 / 30 天或不限 |
| 默认每个会话轮次 | 30 | 每个会话只看最近 N 轮；0 表示不限 |
| 后台索引 | 开 | 启动约 1.5 秒后预热，之后每 15 秒检查、过期自动刷新；关掉后只在搜索时建立 |
| 磁盘缓存 | 开 | 解析结果缓存到磁盘，重启后只重读改动过的会话；关掉后不读也不写缓存 |
| Ctrl/Cmd+F 场景兼容 | 开 | 开启后，Ctrl/Cmd+F 按焦点分工：焦点在代码/纯文本预览内时查找文件内容；在聊天等区域时打开会话搜索。其他插件占用的场景不受此开关控制。 |
| 包含子代理会话 | 关 | 默认不索引子代理会话；开启后它们也参与全局索引与结果 |
| 包含已归档会话 | 开 | 已归档会话仍可被全局搜索命中，但结果只读：不提供打开或跳转，并提示需在 DSH 中取消归档；结果说明显示所含已归档会话数；关闭后不进入全局索引与结果 |

快捷键本身不在这里重复配置——统一在 `设置 → 通用设置 → 快捷键` 管理，那里会提示冲突并可改键。

**为什么默认不包含子代理会话**：子代理日志可能远多于主会话，会占用 400 会话 / 800 万字符的索引额度，把较早的主会话挤出索引，也会用大量非目标结果淹没主会话的结果。需要搜子代理内容时，在 `插件 → 会话搜索 → 设置` 中开启「包含子代理会话」即可。

**已归档会话只供查看**：DSH 不允许直接打开已归档会话。它们默认仍会被检索，结果会标注「已归档」并说明需先在 DSH 中取消归档；会话的「打开」、问题跳转和段落跳转入口都会移除。归档说明使用独立提示条，已归档状态使用禁用样式，结果说明会显示所含的已归档会话数。关闭「包含已归档会话」后，它们不进入全局索引与结果。

全局搜索结果说明只保留「含 N 个已归档会话」「已排除 N 个子代理会话 / 已归档会话」等计数，旁边的「修改设置」按钮会直接打开本插件的设置页；设置页底部的 ⭐ Star 链接可前往 [GitHub 仓库](https://github.com/timefarer/dsh-chat-search) 点 Star。

后台刷新是静默的：不会出现「正在建立索引」进度，也不会打断你当前页面；只有首次启动（没有缓存）或手动点「刷新索引」时才显示进度。正在流式输出的会话会等事件数稳定后再刷新，不会每 15 秒反复整库重建；搜索本身也不会触发重建。

## 隐私

- 只通过宿主的 `sessionQuery` 读取**本地**会话日志。
- 在 `~/.dsh/conversation-search/` 下写三类文件：`recent.json`（最近 8 条查询）、`filters.json`（筛选窗口）、`index/v1/*.json`（按会话的索引缓存，约 4MB）。
- **不访问外部网络**：唯一的请求是浏览器 → 本插件自己的 Host 路由，同源、本机回环，缺少浏览器凭据时返回 401。

### 关于市场的「会联网」标签

插件市场的「它会做什么」来自**静态扫描**：源码里出现 `fetch(` 就标为「会联网」，它无法区分请求发往哪里。本插件唯一的调用是：

```
页面 → POST /conversation-search/api（同源、本机回环、需浏览器凭据）
```

没有外部地址、没有遥测、没有自动更新检查。

## 兼容性与限制

- 目标 DSH `>=0.2.0-rc.1 <0.5.0-0`（0.2.0-rc.1 至 0.4.x；已在 0.4.0-rc.1 上验证）；使用官方 `slots` / `sidebar` / `shortcuts` / `webServer` / `sessionQuery` / `uiWorkspace` 接口，
  以及 `data-chat-node-key`、`data-chat-flow` 两个 DOM 锚点。
- 索引每 15 秒轻量检查；自动重建有 30 秒 TTL 和安全间隔，流式回复期间等事件数稳定后才重建，搜索本身不触发重建；语料上限 400 会话 / 800 万字符；超出时全局页会显示实际覆盖率。单次响应最多 30 会话 × 12 问题 × 8 段落。
- 不支持正则；没有“包含注入上下文”开关；不对外提供 HTTP 检索接口。
- 首次建立索引在 Host 主线程完成；后台维护时只重读有变化的会话。
- 会话内搜索覆盖已加载的消息 + Host 索引里的全部历史；跳转只能落到能加载出来的段落。
- 调试：在 DevTools 执行 `__dshChatSearchDebug = true`，再看 `[dsh-chat-search]` 开头的日志。

## 开发

```powershell
npm run check   # 两个文件 node --check
npm test        # Host 无头测试 + 客户端无头测试
```

两套测试都不依赖第三方包：Host 侧合成日志并驱动 HTTP 路由；客户端侧用极简 React 运行时加载
`client.js`，断言注册项、面板树、全局页、跳转载荷、筛选窗口和快捷键。

设计资料：[`docs/SHOWCASE.md`](docs/SHOWCASE.md)（演示与场景）、[`docs/FEATURES.md`](docs/FEATURES.md)（功能清单）；
已知限制见 [`docs/KNOWN-ISSUES.md`](docs/KNOWN-ISSUES.md)。

## English summary

Conversation search for DeepSeek Harness (`dsh`): a right-sidebar panel and a full-page global search,
paragraph and **file-name** matching, a session → question → paragraph tree, a date/turn filter window,
and a jump that highlights the matched words. Targets DSH `>=0.2.0-rc.1 <0.5.0-0`; MIT.

## License

[MIT](LICENSE)
