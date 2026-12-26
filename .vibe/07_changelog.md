# 变更日志

## [2026-12-27] - T001：SYS-CODE 历史项目体系迁移（只迁移文档）

### 新增
- `.vibe/` 全套 SYS-CODE 模板（15 个体系文件 + `tools/check.ps1`），从 `D:\YHProgram\vibe-coding-system\templates\.vibe` 复制。
- `.vibe/01_requirements/PRD.md`：R001–R082 从旧 `.notes/manage/REQUIREMENTS.md` 逐条迁入为「待确认需求」，新增 R083（本次迁移的工程管理需求），并附旧台账状态/落地说明的来源快照。
- `.vibe/04_defects/bug_list.md`：B001–B049 迁移旧缺陷 49 条；**B050 单独汇总反复修的「检索中…」**，含复现步骤、环境、未定根因、8 条「已尝试但无效方案」。
- `.vibe/04_defects/debug_sessions.md`：B050 的 3 个根因假设与验证方法、已排除方向、历史缺字段声明。
- `docs/AI工具与模型清单.md`：依据 `D:\YHProgram\自进化体系\文档\2026-11-17_模型选型终评_三方合议_v1.7.md` 生成。
- `docs/T001_SYS-CODE迁移报告.md`：迁移计数、来源、未还原信息与 B050 Debug 红线。

### 修改
- 回填 `.vibe/00_PROJECT.md`、`system_design.md`、`tech-stack.md`、`backlog.md`、`current_task.md`、`project_memory.md`、`user_memory.md`、`ADR.md`、`acceptance.md`。
- `docs/README.md` 增加 AI 模型清单与迁移报告入口，并指向 `.vibe/00_PROJECT.md`。
- 在 `backlog.md` 登记 T001（已完成）与 T002–T008（待办）；R081 对应的下一项是 T002。
- 迁移仅改 `.vibe/` 与新增 docs 文件；**未改** `index.js`、`client.js`、`test/`、`package.json` 或版本号。

### 修复
- 本次无业务修复。B050 暂不修（按用户要求先迁移）；前一轮工作树的 `f684c96` 是迁移之前已有的提交，本轮没有改动它。

### 关联文档更新
- `00_PROJECT.md`：最后更新 2026-12-27，「当前进行中」为无进行中任务（下一步 T002 / R081）。
- `PRD.md`：R083 已确认；R001–R082 全部待确认，原状态仅作来源快照。
- `acceptance.md`：新增迁移验收（R083）与现有自动化基线记录。
- `current_task.md`：T001 完成；没有进行中任务。
- `04_defects/debug_sessions.md`：B050 根因假设保留为待验证，不写成已确定。

### 下一步
- 等用户确认迁移结果后，从 backlog 取 **T002 / R081**「返回全局时中断定位/跳转」；当前未开始，不修改业务代码。

### 未提交说明
- 用户原始截图目录 `问题截图/` 含个人信息，**改动有意不提交**（`.notes/` 与 `user-screenshots/` 原本已被忽略）；其余迁移文件单独提交。
- 旧 `.notes` 内部台账保持不变，只作为来源；旧编号不进入 SYS-CODE 编号体系。
