# dsh-chat-search

[![ci](https://github.com/timefarer/dsh-chat-search/actions/workflows/ci.yml/badge.svg)](https://github.com/timefarer/dsh-chat-search/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

简体中文 | [English](README.en.md)

**DeepSeek Harness（`dsh`）的搜索插件**：在整个 DSH 或当前对话里找聊天记录。正文和文件名都能搜，
忘了内容、只记得文件名也能找到；可以按日期范围和每个会话的最近轮次缩小范围。
结果按「会话 → 问题 → 段落」展开，点一下就跳到原文，并高亮命中的词。

默认只看最近 14 天、每个会话最近 30 轮；把任一项清空就不限范围。

> 状态：1.2.9，已在 DSH 0.2.2-rc.3 上验证；支持 DSH ≥ 0.2.0-rc.1。
> 插件用到了少量未公开的 DOM 锚点和客户端服务，DSH 升级后可能失效，我们会尽快跟进。

## 截图

**全局搜索**：占满主内容区的一页结果，范围可选，支持筛选。

![全局搜索](https://raw.githubusercontent.com/timefarer/dsh-chat-search/main/docs/global.png)

**会话内搜索**：右侧栏面板，按轮次分组，显示段落、文件名和命中次数。

![会话内搜索](https://raw.githubusercontent.com/timefarer/dsh-chat-search/main/docs/panel.png)

## 为什么用它

- **文件名也能搜**：用户附件、工具调用里的路径、`apply_patch` 改过的文件都会进索引，文件命中单独成行。
  正文忘了、文件名还记得的时候，这条最有用。
- **结果有层次**：会话 → 问题 → 段落，先看清“这段话在回答哪个问题”，再决定点哪里。
- **范围能收窄**：日期范围 + 每会话最近 N 轮，把“最近两周 / 最近 30 轮”直接做成筛选条件，
  不用搜出一大堆再自己挑。
- **整页看结果**：全局搜索占满主内容区，不是挤在角落的浮层。
- **点了就到**：自动打开会话、定位到段落，命中词高亮，蓝色竖条标出落点。
- **不打断输入**：`Ctrl/Cmd+F` 直接打开面板，回车跳到第一条。

## 功能

- **两个入口**：右侧栏面板搜当前对话；左栏整页搜全部会话。
- **5 档范围**：会话 + 问题 + 段落（默认）、会话 + 问题、仅会话标题、仅问题、仅段落。
- **文件名单独成行**：附件、工具参数、补丁文件头都会被索引。
- **筛选窗口**：日期范围（默认最近 14 天）+ 每会话最近 N 轮（默认 30）；留空即不限；配置会保存。
- **两处编号一致**：轮次用 DSH 自己的 Turn 号，段落号在同一轮内跨消息连续，两边看到的都是「第 N 轮 / 第 M 段」。
- **跳转与高亮**：打开会话 → 定位到轮次 → 浏览器原生高亮命中词；落点左侧显示蓝色竖条，和琥珀色高亮不冲突。
- **快捷键**：`Ctrl/Cmd+F` 打开面板，`Ctrl/Cmd+Alt+Q` 打开全局搜索（避开输入法的 `Ctrl+Shift+F`），
  回车跳第一条，↑/↓ 切换结果；页签关闭沿用宿主的 `Ctrl+W`。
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

> 安装后要**完全退出并重新打开 DSH**：Host 部分只在进程启动时加载一次，刷新页面不够。

## 使用

1. 点会话标题栏的放大镜，或按 `Ctrl/Cmd+F`；
2. 输入关键词，结果按轮次分组，显示角色、第几段和命中次数；
3. 点一条结果，对话会滚到对应段落并高亮命中词；
4. 用筛选行收窄范围（例如 `10-27 ~ 11-09 · 最近 30 轮`）；
5. 要跨会话搜索，点左栏「全局搜索」，结果按 会话 → 问题 → 段落 展开。

## 筛选窗口

| 维度 | 默认 | 留空 | 说明 |
|---|---|---|---|
| 日期范围 | 最近 14 天（含今天） | 任一端留空 = 该端不限 | 按该轮**用户消息时间**，不是会话创建时间 |
| 对话轮次 | 最近 30 轮 | 留空或 0 = 不限 | 每个会话先取最后 N 轮，再按日期过滤 |

- 全局搜索对**每个会话**分别裁剪；会话内搜索只作用于**当前会话**。
- 结果里的「第 N 轮」始终是会话内的真实序号，跳转不会因为筛选而错位。
- 改筛选会立刻重跑当前搜索，不用重新输入关键词。

## 隐私

- 只通过宿主的 `sessionQuery` 读取**本地**会话日志。
- 在 `~/.dsh/conversation-search/` 下写三类文件：
  - `recent.json`：最近 8 条查询；
  - `filters.json`：筛选窗口；
  - `index/v1/*.json`：按会话缓存的解析结果，用来避免每次重启都重建索引（当前约 4MB）。
- **不访问外部网络**：唯一的请求是浏览器 → 本插件自己的 Host 路由，同源、本机回环，缺少浏览器凭据时返回 401。

### 关于市场的「会联网」标签

插件市场的「它会做什么」是**静态扫描**的结果：源码里出现 `fetch(` 就标为「会联网」，它不区分请求发往哪里。
本插件唯一的网络调用是：

```
页面 → POST /conversation-search/api（同源、本机回环、需浏览器凭据）
```

没有外部地址、没有遥测、没有自动更新检查。这个标签只说明“代码有能力发请求”，不代表插件在对外通信。

## 兼容性与限制

- 目标 DSH `>=0.2.0-rc.1`；使用官方 `slots` / `sidebar` / `shortcuts` / `webServer` / `sessionQuery` /
  `uiWorkspace` 接口，以及 `data-chat-node-key`、`data-chat-flow` 两个 DOM 锚点。
- 索引每 30 秒最多重建一次；语料上限 400 会话 / 800 万字符；单次响应最多 30 会话 × 12 问题 × 8 段落。
- 不支持正则；没有“包含注入上下文”开关；不对外提供 HTTP 检索接口。
- 首次建立索引在 Host 主线程完成，会话特别多时会等一次；之后走磁盘缓存。
- 会话内搜索覆盖已加载的消息 + Host 索引里的全部历史；但**跳转**只能落到界面已加载的段落，
  更早的历史若宿主无法加载，会提示“当前无法跳转”。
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
and a jump that highlights the matched words. Targets DSH ≥ 0.2.0-rc.1; MIT.

## License

[MIT](LICENSE)
