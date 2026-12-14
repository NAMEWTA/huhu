# task01.md Issue #25 架构方案、决策记录、正式规格与垂直切片实施计划

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2cg`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2cg`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cg/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cg/report01.md`
- 业务票据和验收 — 无（当前为文档准备阶段，不预建 `evidences/` 报告）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 承接 Wave 1（`t2cc`）已验收的 `research.md`、`reuse.md`、`brief.md` 与 `topic.md` 中 Lead 锁定的八项跨 Change 契约

## 目标与输入

作为团队「架构方案」角色（`claude-opus-5-5` high），为 Change `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/` 撰写完整的决策记录、架构方案、正式行为规格、垂直切片票据与实施计划。**本任务仅写文档，严禁修改任何代码、测试、配置或依赖，严禁创建 `evidences/` 占位报告或 `evidence.md`，严禁派发子 Agent，严禁运行构建或测试。**

必读输入：
1. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`（**必须严格遵守其中 Lead 锁定的八项跨 Change 契约！**）
2. `/home/wta/projects/huhu/AGENTS.md`（未发布阶段不做兼容、资源与测试分工、Electron 与 Web 前端、复用优先）
3. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
4. `/home/wta/projects/huhu/.agents/skills/dev-architecture/SKILL.md` 及 `references/rationale-template.md`
5. `/home/wta/projects/huhu/.agents/skills/dev-spec/SKILL.md` 及 `references/spec-template.md`
6. `/home/wta/projects/huhu/.agents/skills/dev-plan/SKILL.md`、`references/plan-template.md`、`references/plan-review.md`
7. 本 Change 已有材料：
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/source/issue-25.md`
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/brief.md`
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/research.md`
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/reuse.md`
8. 按需读取源码核验细节（如 `packages/contracts/src/plugin-manifest.ts`、`packages/kernel/src/exposure.ts`、`plugin-manager.ts`、`plugins/external.ts`、`capabilities/system.ts`、`apps/engine/src/boot.ts`、`packages/workbench/src/plugins/PluginCenterModule.tsx`、`contributions.ts`）。

必须覆盖的关键架构与规格要点：
1. **`decisions.md`（编号 `D01`…`DNN`）**：逐一正面回应 `brief.md` 的 12 项待决问题与 `topic.md` 契约：
   - `D01` 遵循 `AGENTS.md`「未发布阶段不做兼容」与 Issue #25「旧 Vault 确定性处理」的冲突定案（默认采用直接替换、版本化显式 `userOverride` 偏好格式、不写旧迁移器且绝不删业务数据/外部扩展包；明确记录仓库存在 `v0.0.1–v0.0.3` 标签，将该点标为实施前用户确认开关）。
   - `D02` 全部 11 个内置插件（含内核注册 `mcp`）的 `defaultEnabled` 推荐矩阵（`tasks`/`notes`/`automations` 为 `true`，其余 8 个含 `mcp` 为 `false`/省略），给出每个插件的清晰理由，并标明待用户确认。
   - `D03` 覆盖语义：遵循 Issue 要求，手动开关即便与清单默认一致也持久化为用户覆盖，仅「恢复插件默认」才移除覆盖（明确拒绝 DSH 移除同值覆盖的做法）。
   - `D04` 持久化与执行顺序：采用 DSH 的 `persist-then-apply`（先原子落盘用户意图，再应用运行态），失败时保留用户意图并报告实际状态与原因代码；修复 `ExposureStore` 原子写与 `readOnly` Vault 拒绝写入保护（Lead 已确认 `dispatcher.ts` 未拦截 `plugins.setEnabled` 的只读状态）。
   - `D05` 外部扩展安装与信任边界：支持安装成功并保持关闭；`defaultEnabled: true` 仅决定期望意图，绝不自动绕过内容哈希信任绑定（`trustKey`）、权限批准与只读限制；明确安装事务与启用授权的分界。
   - `D06` 依赖与启停规则：硬依赖绝不静默启用；自动启动遇缺失/关闭硬依赖置为 `dependency-disabled` / `missing-dependency`；手动启用引入 `enableDependencies` / 确认参数并逐项通过信任与权限检查；明确 `optionalDeps` 与 `activation: "on-demand"` 的准确语义（关闭状态的 `on-demand` 插件不被搜索/工具枚举/旧引用唤醒）。
   - `D07` `plugins.list` 统一投影模型（`desiredEnabled`、`selectionSource: "default" | "user"`、`defaultEnabled`、`runtimeState`、`reasonCode`、`missingOrDisabledDeps`）及桌面/Web 首屏无闪现规则（`contributions.ts` 初始未就绪时不渲染插件贡献，仅渲染宿主管理入口）。
   - `D08` UI 原型门禁：插件中心意图开关、状态/原因展示、恢复默认按钮及依赖启用确认弹窗的可见改动须在 UI 实施票开工前经 `dev-prototype` 交付并获用户确认（非 UI 内核/引擎票不受阻塞）。
2. **`design.md`**（按 `dev-architecture/references/rationale-template.md`）：
   - 问题与约束 → 调用者视角真实用法（至少 2–3 个真实调用点：启动协调 `boot.ts`、管理能力 `plugins.setEnabled` / `plugins.resetToDefault`、工作台消费 `plugins.list` 投影）→ 推荐形态（核心类型草图、状态所有权、期望态计算纯函数、状态迁移与并发串行化、先拒调用再 `dispose` 关停顺序、跨 #24/#21 契约边界）→ 候选方案比较（至少 2 个真正不同的结构方案，如「双偏好文件统一策略层 vs 单一合并存储」或「persist-then-apply vs apply-then-persist」，说明深模块评价）→ 接受的权衡 → 开放问题与风险 → 下一步实现。
3. **`spec.md`**（按 `dev-spec/references/spec-template.md`）：
   - 完整问题、目标体验、来源与约束、全部核心场景与行为契约（九格规则与非法清单诊断、发现与启动分离、按 Vault 偏好保存与恢复默认、外部扩展安装保持关闭与信任/哈希/只读/回滚、硬依赖不绕过与手动确认启用、关闭后跨工作台/Engine/CLI/MCP/进程定时/Automations 可观察结果、全关可用性）、可勾选验收矩阵（完整覆盖原 Issue 全部验收条款并细化编号如 `P01`…`PNN`）、实现决定、验证决定、UI 节（引用 T3 设计系统与 `dev-prototype` 前置条件）、范围之外、待决问题、现状证据（基线 `b391f0a6`）。
4. **`tasks/01-<slug>.md` … `tasks/NN-<slug>.md`** 与 **`plan.md`**（按 `dev-plan` 模板）：
   - 建议拆为 5–6 张垂直切片票（例如：`01` 契约与清单校验 + 11 个内置清单声明、`02` 偏好存储原子写/只读保护与统一期望态解析、`03` 生命周期/依赖阻断与管理能力投影（含 `resetToDefault` 与依赖确认参数）、`04` 外部扩展安装默认关闭与信任/回滚对齐、`05` 工作台插件中心与首屏贡献过滤（标明 `dev-prototype` 确认前置 + `zh-modern-web-guidance`）、`06` 受影响测试夹具收敛与端到端回归规格）。
   - 先逐张写完 `tasks/*.md`，再通读所有票组装 `plan.md`（包含 DAG、文件唯一写者边界、规格覆盖反查表确保原 Issue 每项要求和验收均有实现票与验证入口、验证分工严守 `AGENTS.md`）。
   - 同时把 `brief.md` 中的 `spec.md` 与 `decisions.md` 占位文字更新为实际相对链接。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、本协作目录
- 可写业务范围 — 仅允许写入 `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/` 下的：
  - `decisions.md`
  - `design.md`
  - `spec.md`
  - `plan.md`
  - `tasks/01-*.md` … `tasks/NN-*.md`
  - `brief.md`（仅补入 `spec.md`、`decisions.md` 链接）
- 禁止改动 — 任何源码、测试、配置、依赖、其他 Change 目录、`source/`、`research.md`、`reuse.md`、`topic.md`、`manifest.tsv`、`task01.md`；禁止创建 `evidences/` 或 `evidence.md`
- 预期产物 — 上述完整文档集，无死链、DAG 无环、完全符合 `topic.md` 跨 Change 契约与 `AGENTS.md`。

## 验收与验证

1. 交付前自行核对：
   - 所有 Markdown 相对链接和锚点均指向真实存在的文件与标题。
   - `tasks/*.md` 与 `plan.md` 的票据一一对应、拓扑排序无环、原 Issue 全部行为与验收条款 100% 覆盖。
   - 未创建 `evidences/` 或 `evidence.md`，`git diff` 为空（零源码改动）。
2. 发布回执并回告 Lead。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。以目标机器及连接上下文核对自身 `HC_TERMINAL_ID`。
2. 先查准确的报告路径。已有身份匹配的终稿则仅回告路径；无终稿时，只有 manifest 当前行匹配且为 `active` 才开始。
3. 一个终端同时执行一项任务。
4. 在给定范围内写产物并核对链接与 `git status`。
5. 先写完整临时稿（如 `report01.md.tmp`）并核对身份，再用不覆盖目标的方式（`ln` + `rm`）发布终稿 `report01.md`。
6. 终稿发布后执行 `hc send t2c8 "已完成 t2cg/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cg/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cg
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cg/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cg/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出全部交付文件绝对路径、票据数、关键架构决定编号、链接/DAG 自检结论。>

## 阻碍与接续

<无阻碍写无；否则列出阻塞项与需用户确认的决策编号。>

## Lead 验收

<worker 留空。>
```
