# 会话搜索（dsh-chat-search）

## 一句话描述

DeepSeek Harness（DSH）的搜索插件：在全部会话或当前会话里检索聊天正文、问题、段落与文件名，点击结果跳到原文并高亮，可按日期范围和轮次窗口筛选。

## 项目标识

- **项目名称**：dsh-chat-search（界面名：会话搜索）
- **领域类型**：① 纯代码开发类（DSH 插件：Node.js Host + Web 客户端）
- **当前状态**：维护中（1.3.3 已发布；1.4.0 待发布，发版暂停；存在未决缺陷 B050）
- **最后更新**：2026-12-27
- **最近重大变更**：完成 SYS-CODE 体系迁移（T001 / R083）；迁移阶段未改业务代码，也未修 B050
- **体系版本**：V6.0

## 快速导航（AI 必读顺序）

1. `01_requirements/PRD.md` → 待确认需求（R001–R083）与旧台账来源快照
2. `02_architecture/system_design.md` → 真实架构与数据流
3. `02_architecture/tech-stack.md` → 运行环境、依赖边界与配置路径
4. `03_tasks/current_task.md` → 当前状态与下一项可执行任务
5. `03_tasks/backlog.md` → 待办与已完成任务
6. `04_defects/bug_list.md` → 缺陷台账（B050 是当前反复修的「检索中…」）
7. `04_defects/debug_sessions.md` → B050 的假设 / 验证 / 结论复盘
8. `05_memory/project_memory.md` → 特殊约束、历史踩坑与未决疑问
9. `06_decisions/ADR.md` → 关键决策原因
10. `07_changelog.md` → 本次迁移及后续变更

## 当前进行中

- [ ] **无进行中任务**：SYS-CODE 迁移（T001）已收尾；下一步等待用户确认后执行 **T002 / R081**「返回全局时中断定位/跳转」，当前未开始（用户要求迁移后立即停下、暂不修 B050）。

## 如何使用本体系

- 新 AI 接手时，先读本文件，再按「快速导航」顺序读取相关文件；**Debug 前必须先读 `04_defects/bug_list.md` 与 `04_defects/debug_sessions.md`**。
- 所有关键信息必须落盘到 `.vibe/`，不依赖平台记忆；实质改动同步 `07_changelog.md` 与相关文档。
- 迁移之前的历史管理台账在 `.notes/manage/`（Git 忽略、仅本地）；它是历史来源，不是当前体系入口，历史编号 R/B/T 不再用作 SYS-CODE 编号。
- 最新迁移报告：`docs/T001_SYS-CODE迁移报告.md`；AI 工具与模型清单：`docs/AI工具与模型清单.md`。
