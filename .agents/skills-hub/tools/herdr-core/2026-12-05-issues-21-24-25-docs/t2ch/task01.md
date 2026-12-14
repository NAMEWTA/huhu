# task01.md Issue #24 架构方案、决策记录、正式规格与垂直切片实施计划

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2ch`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2ch`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ch/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ch/report01.md`
- 业务票据和验收 — 无（当前为文档准备阶段，不预建 `evidences/` 报告）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 承接 Wave 1（`t2cd`）已验收的 `research.md`、`reuse.md`、`brief.md` 与 `topic.md` 中 Lead 锁定的八项跨 Change 契约

## 目标与输入

作为团队「架构方案」角色（`claude-opus-5-5` high），为 Change `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/` 撰写完整的决策记录、架构方案、正式行为规格、垂直切片票据与实施计划。**本任务仅写文档，严禁修改任何代码、测试、配置或依赖，严禁创建 `evidences/` 占位报告或 `evidence.md`，严禁派发子 Agent，严禁运行构建或测试。**

必读输入：
1. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`（**必须严格遵守其中 Lead 锁定的八项跨 Change 契约！**）
2. `/home/wta/projects/huhu/AGENTS.md`
3. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
4. `/home/wta/projects/huhu/.agents/skills/dev-architecture/SKILL.md` 及 `references/rationale-template.md`
5. `/home/wta/projects/huhu/.agents/skills/dev-spec/SKILL.md` 及 `references/spec-template.md`
6. `/home/wta/projects/huhu/.agents/skills/dev-plan/SKILL.md`、`references/plan-template.md`、`references/plan-review.md`
7. 本 Change 已有材料：
   - `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/source/issue-24.md`
   - `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/brief.md`
   - `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/research.md`
   - `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/reuse.md`
8. 按需读取源码补齐 Wave 1 标注的细部事实（例如 `plugins/automations/src/engine/service.ts`、`plans.ts`、`periodic-plans.ts`、`periodic-occurrences.ts`、`task-scan-occurrences.ts`、`task-scan-tools.ts`、`plugins/notes/src/engine/wiki/capabilities.ts:85-98`、`plugins/mail/src/engine/outbox.ts`、`plugins/ssh/src/engine/monitor-plans.ts`、`monitors.ts`、`scripts/lint-scheduling.mjs`）。

必须覆盖的关键架构与规格要点：
1. **`decisions.md`（编号 `D01`…`DNN`）**：逐一正面回应 `brief.md` 的 9 项待决问题与 `topic.md` 契约：
   - `D01` 动作注册与生命周期归属：明确 `ActionRegistry` + `PlanService` 归属 `plugins/automations` 暴露的 Kernel 托管服务（由 Kernel 注入调用插件真实身份 `pluginContext`，拒绝伪造来源），并明确插件停用/未启用时的语义（不加载未知回调、已有计划显示 `blocked / plugin-disabled`、恢复后 `ensureBuiltin` 幂等补齐且保留用户覆盖）。
   - `D02` 单一调度核心与存储收敛：彻底合并现有 6 套分散存储与双轨调度器（规则 `Scheduler` 与周期引擎统一至同一版本化计划存储、统一时钟计算与 SQLite 发生日志），淘汰硬编码 5 插件名单与全部 11 处旧格式读取器（含 `plugins/notes/src/engine/wiki/capabilities.ts` 改用 `ensureBuiltin`）。
   - `D03` 全部现役消费者分类定案：逐一锁定 `tasks`（默认扫描=内置、To Do 提醒/模板派遣=用户）、`mail`（每账户同步=内置、指定版本草稿定时发送=用户一次性）、`versioning`（pull/push=内置）、`notes`（知识/Wiki 阶段维护=内置，显式新建=用户）、`ledger`（固定收支=用户）、`ssh`（转发恢复=用户；监控面板采样收敛双轨方案并在 `decisions.md` 标明需确认的面板/目标归属）、`homecli`（会话观察=用户；回执 ACK 保持技术定时）、`inbox`（提醒模板=用户）、`safe`（自动锁定保持技术定时）、`workbench`（专注倒计时标为待用户确认是否继续作为业务计划或归用户计划）。
   - `D04` 字段级策略引擎与锁定一致性：`editableFields`/`fixedFields`/`allowedOperations` 由 Engine 按 `managementKind × ActionDefinition × 权限 × 来源可用性` 唯一计算，写接口仅接收变更 patch + `expectedRevision` + `intentId`，混入锁定字段或未知字段整体拒绝，桌面/Web/CLI/MCP/内部路径共用同一守卫。
   - `D05` 时间、DST、错过窗口与崩溃恢复三断点（已登记未送 / 已送未确认 / 有回执）：统一 `settings.time.zone`，预览与执行共用同一纯计算函数；明确每类动作的错过策略默认值（扫描可合并一次、提醒过期记错过、邮件仅在显式有效窗口内发送）。
   - `D06` 跨 #21 稳定 Web 主体归一化：`TaskScanOccurrences` 及新 `PlanService` 意图摘要直接采用 `[vaultInstance, "web", webKeyId]`（临时资源保持 `web:<sessionId>`）。
   - `D07` `lint-scheduling.mjs` 箭头函数自调度 `setTimeout` 门禁补强。
   - `D08` UI 原型前置门禁：自动化中心统一列表/筛选/详情/动态表单/锁定展示及 Tasks/Mail 来源视图投影的新可见交互须在 UI 实施票前完成 `dev-prototype` 交付并获用户确认（非 UI 契约/引擎/消费者后端票不受阻塞）。
   - `D09` 上游固定提交诚实边界：Orca `272f5641`、T3Code `6a00740f`、Cronicle `58594f35`、Kestra `61fba498` 仅以 Issue 固定 URL 引用，标注“复制前需拉取对应提交核对”。
2. **`design.md`**（按 `dev-architecture/references/rationale-template.md`）：
   - 问题与约束 → 调用者视角真实用法（① 业务插件注册 `registerAction` + `ensureBuiltin`；② 工作台/CLI/MCP 调用 `preview` / `createUser` / `update` / `runNow`；③ Personal Bot #23 未来每对象确保内置计划的最小对接示例）→ 推荐形态（核心 TypeScript 接口、声明式参数 schema、内置默认值与用户覆盖分存模型、SQLite 计划索引与发生/效果表结构（满足 1,000 计划 / 100,000 发生分页性能）、三断点恢复状态机）→ 候选方案比较（至少 2 个真正不同的架构方案，如「统一表驱动通用调度引擎 vs 保留规则/周期双内核仅统一外观门面」、「动作注册放 Kernel 清单 vs 放 Automations 运行时托管注册表」）→ 接受的权衡 → 开放问题与风险 → 下一步实现。
3. **`spec.md`**（按 `dev-spec/references/spec-template.md`）：
   - 完整问题、目标体验、来源与约束、全部核心场景与行为契约（两类管理类型与来源正交、内置定义升级与用户覆盖保留/恢复默认、字段级锁定与混合补丁整体拒绝、注册即接入零中心修改、统一工作台列表/详情/编辑/预览/立即运行、三条真实业务链 To Do 提醒 / Tasks→homecli / Mail 指定版本草稿定时发信、其余全部现役消费者迁移、时间/时区/DST/错过策略/并发与崩溃三断点恢复、1,000 计划 × 100,000 发生规模基线、零兼容切换与旧代码删除）、细化编号验收清单（完整覆盖 Issue #24 全部 8 大验收条款）、实现决定、验证决定、UI 节（引用 T3 设计系统与 `dev-prototype` 前置条件）、范围之外、待决问题、现状证据（基线 `b391f0a6`）。
4. **`tasks/01-<slug>.md` … `tasks/NN-<slug>.md`** 与 **`plan.md`**（按 `dev-plan` 模板）：
   - 建议拆为 7–8 张垂直切片票（例如：`01` 统一计划/动作/策略契约与字段校验引擎、`02` 动作注册表、内置定义与版本化计划存储（含插件停用恢复与 `ensureBuiltin`）、`03` 统一时钟/预览/SQLite 发生日志与崩溃三断点恢复（含规模索引）、`04` Tasks 业务链（默认内置扫描 + To Do 提醒 + 模板派遣 homecli，接稳定主体规范）、`05` Mail 指定版本草稿定时发信动作与每账户内置同步、`06` 其余现役消费者迁入与 11 处旧兼容读取器切除 + `lint-scheduling` 门禁补强、`07` 统一自动化工作台、动态参数表单与 Tasks/Mail 来源视图投影（标明 `dev-prototype` 前置 + `zh-modern-web-guidance`）、`08` 最小测试插件「注册即接入」验证、规模基准脚本与全链路 E2E 规格）。
   - 先写完全部 `tasks/*.md`，再组装 `plan.md`（DAG、写者边界、规格覆盖反查表确保原 Issue 每条要求均有实现票与验证入口、验证分工严守 `AGENTS.md`）。
   - 同时补齐 `brief.md` 对 `spec.md`、`decisions.md` 的相对链接。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、本协作目录
- 可写业务范围 — 仅允许写入 `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/` 下的：
  - `decisions.md`
  - `design.md`
  - `spec.md`
  - `plan.md`
  - `tasks/01-*.md` … `tasks/NN-*.md`
  - `brief.md`（仅补入 `spec.md`、`decisions.md` 链接）
- 禁止改动 — 任何源码、测试、配置、依赖、其他 Change 目录、`source/`、`research.md`、`reuse.md`、`topic.md`、`manifest.tsv`、`task01.md`；禁止创建 `evidences/` 或 `evidence.md`
- 预期产物 — 上述完整文档集，无死链、DAG 无环、完全符合 `topic.md` 跨 Change 契约与 `AGENTS.md`。

## 验收与验证

1. 交付前自行核对所有 Markdown 相对链接与锚点、`tasks/*.md` 与 `plan.md` 一一对应且 DAG 无环、未创建 `evidences/` 或 `evidence.md`、`git diff` 为空。
2. 发布回执并回告 Lead。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。以目标机器及连接上下文核对自身 `HC_TERMINAL_ID`。
2. 先查准确的报告路径。已有身份匹配的终稿则仅回告路径；无终稿时，只有 manifest 当前行匹配且为 `active` 才开始。
3. 一个终端同时执行一项任务。
4. 在给定范围内写产物并核对链接与 `git status`。
5. 先写完整临时稿（如 `report01.md.tmp`）并核对身份，再用不覆盖目标的方式（`ln` + `rm`）发布终稿 `report01.md`。
6. 终稿发布后执行 `hc send t2c8 "已完成 t2ch/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ch/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2ch
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ch/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ch/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出全部交付文件绝对路径、票据数、关键架构决定编号、链接/DAG 自检结论。>

## 阻碍与接续

<无阻碍写无；否则列出阻塞项与需用户确认的决策编号。>

## Lead 验收

<worker 留空。>
```
