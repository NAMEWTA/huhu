# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2ck
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ck/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ck/report01.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

Issue #25 的正式规格包含 P01–P42，实施计划收录七张独立票。P42 对应旧 Vault 的确定性处理。计划将原 Issue 四项行为契约、四类关闭后观察、三步实施顺序与六条原始验收映射到具体票据及验证入口。以下为本次新增或更新的全部业务文件。

- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/spec.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/tasks/01-manifest-default-contract.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/tasks/02-preferences-and-startup-reconcile.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/tasks/03-management-projection-and-dependencies.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/tasks/04-external-install-and-trust.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/tasks/05-plugin-center-prototype.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/tasks/06-plugin-center-ui.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/tasks/07-fixtures-and-e2e-regression.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/plan.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/brief.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/decisions.md`
- `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/design.md`

沿用 Opus 的 D01–D11。新格式由 PluginPreferences 独占，先保存意图再协调执行，插件总开关、运行态和工具授权独立。内置与外部共用默认值公式，外部激活保留准入检查。工作台消费 Engine 的统一投影。简报已补齐四个权威入口。决策与设计中分别修复 510 和 276 个反引号转义，并修正设计指向 D11 的标题锚点。与接手原件作上述语法修正后的 SHA-256 逐一比对一致，接口形状和既有决定均已保全。

在基线 `b391f0a6993dc616db1ba985c9532411cac8a6f2` 完成文档自检。

- 解析 Change 的 16 份 Markdown，核对 244 处本地引用，其中 82 处含标题锚点。路径与锚点均可解析。
- 从票内“直接依赖”提取 11 条边，与计划表逐行一致。七张票在计划中各有一个文件链接，拓扑移除结果为 `{01,05} → {02} → {03} → {04} → {06} → {07}`，无环。
- 核对规格连续的 42 个未勾选验收号与反查表。19 行分别覆盖 P01–P42，原 Issue 末尾的六个复选框均有实现和验证归属。
- `git diff --exit-code` 与 `git diff --cached --exit-code` 均为零且无输出。未跟踪文件限定在本批次文档目录，未创建 `evidences/` 或 `evidence.md`。

**未运行的验证**　按本派发单，未运行单测、E2E、类型检查、构建、打包或实际应用视觉验收。未启动其他 Agent 或工作树。

## 阻碍与接续

本次文档交付无阻碍。K1 旧 Vault 处理及 K2 十一项内置默认值仍是实施前确认项。取得实施授权后可从 01 和 05 开始。06 的开工条件包括用户对 05 固定资源指纹及实际场景的确认。

## Lead 验收

- 清单决定：`done`（2026-12-05 13:04 +08:00，Lead `t2c8` 验收通过）
- 核验产物：`.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/{spec.md,plan.md,tasks/01..07,brief.md}` 及修正语法后的 `decisions.md`/`design.md` 均已核对；7 票 DAG 无环，P01–P42 全覆盖，零源码改动，无 `evidences/` 占位。
- 后续安排：回收临时 worker `t2ck`，待 #24/#21 落盘后由 Lead 编制批次 `program.md` 并进入独立审查。
