# 独立双轴文档复核（Round 2 · 核验 B01–B07 与 N01–N05 修订）

## 身份与核对

- 执行终端：`t2cp`（Codex `gpt-6.2-sol` high）
- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- 开始前核对 `HC_TERMINAL_ID=t2cp` 与 `manifest.tsv` 中 `t2cp` 行已指向 `task02.md`（`active`）。
- 严格遵守：**仅允许更新 `.agents/dev/changes/2026-12-05-program-issues-21-24-25/review.md` 与本目录 `report02.md`**，禁止修改任何其他文档、源码、测试、配置或创建 `evidences/` / `evidence.md`。不运行构建、打包、单测或 E2E。

## 任务目标

Lead 已针对你 Round 1 审查报告（`.agents/dev/changes/2026-12-05-program-issues-21-24-25/review.md`）中的 **7 项阻塞缺陷（`B01`–`B07`）** 与 **5 项建议修订（`N01`–`N05`）** 完成全部文档修订。请你对修订后的四个 Change 及协作主题 `topic.md` 执行独立 Round 2 复核，逐项核实是否真正闭环、是否引入新的前后矛盾或路径/符号错误，并更新 `review.md` 与产出 `report02.md`。

## 逐项复核清单

### 一、阻塞缺陷 `B01`–`B07` 闭环核验

1. **B01（#21 登录路径 vs 双凭据拒绝）**：核对 `#21` `decisions.md`、`design.md`、`spec.md`、`tasks/03`、`tasks/04`：
   - 双凭据 `400 ambiguous-credentials` 是否严格限定在 `/api/v1/{call,capabilities,operations}` 业务入口？
   - `POST /api/v1/session` 是否明确只校验同源 + Web Key Bearer，忽略失效/撤销/重启前旧 cookie，并在已有有效 cookie 时撤销旧会话并替换为新会话？
   - `tasks/03`、`tasks/04` 是否补齐四类回归（有效旧 cookie 切换、重启/撤销后旧 cookie 重登、另一 Key 链接切换、业务入口双凭据拒绝）？
2. **B02（#21 Tool 调用者 Key 管理边界）**：核对 `#21` `decisions.md`、`spec.md`、`plan.md`、`tasks/03`、`tasks/04`：
   - `access.keys.list`、`create`、`revoke` 三项是否全部限定 `exposable: false`（仅授权工作台与本机 control），Tool / `http` 调用者三项一律拒绝？
   - `plan.md` B08 及 `tasks/03`、`tasks/04` 验收口径是否完全一致，无残留“Tool 可 list 自身”的表述？
3. **B03（#24 SQLite 只读 Vault 入口 & Vault 数据包排除契约）**：核对 `#24` `decisions.md`、`design.md`、`spec.md`、`plan.md`、`tasks/02`、`tasks/03`、`#21` `tasks/08`、`program.md` 及基线 `packages/vault/src/vault.ts`、`packages/vault/src/package/package.ts`：
   - 只读 Vault 是否明确直接只读打开 `<vault.root>/.huhu/automations/automations.sqlite`（不走 scratch `stateDir`，无库则空视图且零创建/零领取）？
   - `packages/vault/src/package/package.ts` 的 `localState` 是否明确排除 `.huhu/automations/automations.sqlite*`（含 `-wal`、`-shm`、`-journal`），且 `#21 08` 复用同一排除契约并补齐目录不可写、解包到新物理目录、并发写入导出回归？
4. **B04（#24 获准第三方插件正向注册路径）**：核对 `#24` `decisions.md`、`design.md`、`spec.md`、`tasks/02`、`tasks/09` 及基线 `packages/kernel/src/plugins/external.ts`：
   - 是否基于基线真实机制（`contributes.automationActions` + `ExternalPlugins.entry(info)` `apply(ctx, api)` + `api.useService("automations.host")` 桥接 `ExternalPlugins.runCommand(host, ...)`）写清已授权（`automations.register`）外部插件的正向注册、执行/`inspect`、停用/卸载/撤权闭环，同时保持“不引入外部 HTTP webhook 回调服务器”边界？
   - `tasks/02` 与 `tasks/09` 是否补齐获准外部插件安装→授权→注册→执行→停用/卸载正向用例？
5. **B05（#24 恢复 `inspect` 三态判定）**：核对 `#24` `decisions.md`（D05）、`design.md`、`spec.md`、`tasks/03`、`tasks/05`：
   - `InspectResult` 是否全处统一为严格三态（`accepted` / `confirmed-not-accepted` / `unknown`）？
   - 临时查询错误、超时、空结果是否一律判 `unknown`（零重送），仅 `confirmed-not-accepted` 且 `redeliver: "idempotent"` 才以原 `operationRef` 重送？
6. **B06（`AGENTS.md` 零兼容硬约束 vs 旧数据迁移开关）**：核对 `#25` `decisions.md`、`spec.md`、`plan.md`、`tasks/02`、`tasks/07`、`#24` `decisions.md`、`spec.md`、`plan.md`、`program.md`、`topic.md`：
   - 是否彻底移除将“旧格式读取/一次性迁移”作为本批次可选实施开关的措辞？
   - 当前批次唯一可执行口径是否统一为严格遵循 `AGENTS.md` 直接替换（仅确认升级/重建说明，不写旧格式读取器或迁移分支；若未来变更兼容政策须另开新 Change）？
7. **B07（7 阶段 `boot.ts` 启动顺序、跨 Change 交接与原型产出方）**：核对 `program.md`、`topic.md`、`#25` `plan.md`/`tasks/04`/`tasks/07`、`#24` `plan.md`/`tasks/02`/`tasks/07`/`tasks/08`/`tasks/09`、`#21` `plan.md`/`tasks/02`/`tasks/03`/`tasks/04`/`tasks/08`/`tasks/09`：
   - 四处文档的 `boot.ts` 7 阶段启动顺序是否一致（Vault/偏好 → 插件注册 → #25 内置激活 → #24 内置动作注册/`ensureBuiltin` → 私有回环 → #25 外部激活与 #24 已授权外部动作注册 → #21 公开 Host 与 `McpRegistries`）？
   - 跨 Change 依赖与共享文件交接是否逐票对齐（`#24 02` 接 `#25 04`、`#21 04` 接 `#24 07`、`#21 02` 接 `#25 03` 而非 `05–07`、`#21 03` `web-share.spec.ts` 改名接 `#25 07`）？
   - `#24 08` 与 `#21 P1/P2` 的原型产出方、存放目录和 `prototype-review.md` 确认路径是否在 `program.md` 与对应成员票一致写明？

### 二、建议修订 `N01`–`N05` 闭环核验

1. **N01**：8 项共享静态诊断码与 `blocked / plugin-disabled` 调度判据的区分，以及 `cleanup-unconfirmed`、`awaiting-activation` 在非插件中心消费者中的语义是否一致？
2. **N02**：`packages/workbench/src/contributions.ts` 留在原包、`PluginFilter`/`WorkbenchApp`/`appearance.bindVault` 迁往 `packages/workbench-app`，以及 `#25 07 → #24 09` 在 `automation-center.spec.ts` 中 P36 的交接记录是否一致？
3. **N03**：`#21 research.md` 中 `apps packages plugins scripts` 漂移统计（`A 37 / M 328 / D 0 / R 0`）、上游仓库路径归属（DeepSeek Harness / T3 Code / 拟建 `apps/web`）及 `#24 boot.ts` 接线行是否准确？
4. **N04**：K2 矩阵调整（尤其 `automations` / `mcp`）对 `#24`、`#21`、批次旅程的下游联动，以及 `#25 D06` 中父插件硬依赖 `on-demand` 期望开启插件的处理规则是否清晰？
5. **N05**：`program.md` 资源门槛（20 GiB 含独立开发服务器、运行期停工作含 OOM 告警、`temp/dev/verify.lock` 使用约定）及 `#21 D02` 确认摘要（补全局每分钟失败 120 次限流）是否完整准确？

### 三、程序化复验

1. 重新运行 `remark-parse` + `remark-gfm` 检查全部 4 个 Change 与 `topic.md` 的 Markdown 链接与锚点（要求 0 断链、0 无效锚点）。
2. 重新复核 26 张票 1:1 映射与局部/跨 Change 依赖 DAG 无环。
3. 运行 `node .agents/skills/dev-plan/scripts/check-evidence.mjs`（三个成员 Change）与 `node scripts/check-development-evidence.mjs`，确认均退出 0 且无 `evidences/` 或 `evidence.md`。
4. 运行 `git diff --exit-code` 与 `git diff --cached --exit-code`，确认零已跟踪文件被改动；抽查本轮新增提及的基线文件路径与符号（如 `external.ts`、`package.ts`、`contributions.ts` 等）确认真实存在。

## 交付要求

1. **更新 `.agents/dev/changes/2026-12-05-program-issues-21-24-25/review.md`**：
   - 保留 Round 1 的完整发现作为审计轨迹；
   - 更新程序化核验数据（或附 Round 2 核验数据），新增 `## 复核记录（Round 2）` 逐项给出 `B01`–`B07`、`N01`–`N05` 的核验状态（已闭环 / 残留问题）及具体证据路径；
   - 更新 `## 结论`（若 0 阻塞且无新引入缺陷，明确给出 **通过**；若有残留或新阻塞，如实列清并给 **修订阻塞缺陷后通过**）。
2. **回执 `report02.md`**：
   - 原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/report02.md`（先写 `report02.md.tmp` → `ln` → `rm`），写清 Round 2 结论、逐项状态、程序化检查输出摘要及是否残留任何阻塞项。
   - 写入后执行 `hc send t2c8 "已完成 t2cp/task02.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/report02.md。Round 2 结论：<结论摘要>"`。
