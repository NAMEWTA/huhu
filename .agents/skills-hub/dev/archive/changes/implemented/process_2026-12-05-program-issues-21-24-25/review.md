# 批次实施前审查记录

## 2026-12-07 七成员审查结论

本轮审查以 [main@18aa6be](https://github.com/NAMEWTA/huhu/commit/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8) 为读取基线。与 b2b1352b 相比，五次提交均在 `.agents/`，七成员的生产代码、测试和工作流树相同。五个目标 Issue 仍开放且无评论。以下是对目标、规格、分票和原型的审查结果；产品验收仍由冻结候选提供。[父编排](program.md) · [逐票状态](handoff.md)

| 审查位置 | 会怎样影响实施 | 已写回的决定 |
| --- | --- | --- |
| #24 与 #28 的终端动作 | 两票原先分别要求在旧保护服务上迁移和删除同一服务，旧规则文件身份也无法承担新计划的批准绑定。 | #28 01 交 HC 服务；#24 06 合作完成后端、#24 08 完成审批界面；#28 02 交 CLI/Engine 测试并收齐两部分证据。#28 03 直接使用核心 Select。 |
| 业务票的开工条件 | 部分票要求重新签收 Web Key、自动化页面或任务详情，另有示例会把未来插件变成当前调度依赖。 | #21、#24、#25、#27 在各自票中引用已确认范围。SSH 按面板建内置计划，专注任务归用户计划；Actions 的按对象登记用实际 Mail 账户演示。 |
| UX、业务与用户界面契约 | 动效票指向被替换的任务编辑器、自动化规则编辑器，普通控件的焦点、圆形和动效有多个写者。 | 业务票先交真实界面，UX 与核心 UI 在同一域同一提交接手。#27 的圆形快速提交与完成控件、窄屏分类和标签按业务原型验；核心 P1–P4 验动作、焦点、重试与专业渲染；UX 取样只校准手感。 |
| 宿主与发布写者 | 七处工作台反馈挂载和编辑器独立挂载跨文件分布；许可台账、生成物和共享 E2E 原先分配给多个写者。 | 宿主根负责反馈，各模块移除自己的实例；#28 04 → #21 10 交台账，Wave 6 汇合后生成 notices。共享 E2E 在前一写者交出 SHA 后接手，七项共用 Wave 7 冻结候选。 |
| 确认值与复原 | 项目中同时存在产品已签的形状、待定的断点，以及字节不同的同一版原型。 | 保留 G01–03、G05 的原待决范围。#24 冻结包和 LF 检出分别记指纹，实测唯一差异是 croner 许可换行。已签资源保留原版本。 |

**实际复核。** 逐目录计数为 #21 十票、#24 九票、#25 七票、#27 六票、#28 八票、UX 十二票、核心 UI 九票，共 61。已存 22 份分票报告，根验收报告为零。父图按 Mermaid 箭头展开为 43 个节点，依赖可拓扑排序。六套原型按仓库算法重新计算目录指纹，冻结包逐文件比较；其中五套签过对应交互，UX 仍待具体手感、术语和断点确认。已核对六套 HTML/CSS 本地资源、脚本语法、导航和现行规格/计划/票据的仓库文件链接。历史审查内的临时日志路径属于当时主机。此次没有重跑产品测试、真机与浏览器视觉验收，也没有新签收。

---

以下为当时固定候选的历史记录。前四轮针对 #21、#24、#25，随后扩展至 #27 及四项原型；历史结论保留原时间与验证范围。

## 审查范围、基线与独立性

审查三个成员的 Issue 快照、简报、调研、复用、决策、设计、规格、计划和 26 张实施票，以及批次计划和 Herdr Core 协作主题。源码基线为 `main@b391f0a6993dc616db1ba985c9532411cac8a6f2`，本地 `HEAD` 与 `main` 一致。本轮结论针对实施前文档和基线源码，业务验收由后续实现候选版产生。 [批次计划](program.md) · [协作主题](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md) · [项目指令](../../../../../../../AGENTS.md)

Herdr Core 启动参数确认本次为独立的 Codex `gpt-6.2-sol`（high）会话。对 Wave 1 Haiku 调研和 Wave 2 Opus 已交回的决策、设计材料为跨家族复核。Claude Pro 周额度耗尽后，Lead 按全 GPT 兜底流程用 Codex `gpt-6.2-astra` 接续规格与计划。本次对这些接续内容是同家族独立会话复核。 [团队分工](../../../../context/team/huhu-development.md) · [兜底分工](../../../../context/team/huhu-development-gpt.md)

## 程序化核验

| 范围 | Markdown 份数 | 本地引用（含同页锚点） | 带锚点引用 | 票据与依赖 | `check-evidence.mjs` |
| --- | ---: | ---: | ---: | --- | --- |
| #25 | 16 | 244 | 82 | 7 张、11 条边，1:1、局部无环 | 退出码 0，0 份同名报告 |
| #24 | 18 | 234 | 78 | 9 张、12 条边，1:1、局部无环 | 退出码 0，0 份同名报告 |
| #21 | 19 | 246 | 159 | 10 张、13 条边，1:1、局部无环 | 退出码 0，0 份同名报告 |
| 批次 `program.md` | 1 | 33 | 0 | Mermaid 14 个节点、15 条边，无环 | 不适用 |
| Herdr Core `topic.md` | 1 | 0 | 0 | 不适用 | 不适用 |
| **合计** | **55** | **757** | **319** | **26 张成员票** | **三个成员均无 `evidences/` 目录或根 `evidence.md`** |

- 使用现有 `remark-parse` 与 `remark-gfm` 读取正式链接、图片引用、可见 HTML 的 `href/src`，解析相对路径和百分号编码，对照标题 slug 与显式 `id/name`。699 处含本地目标路径，58 处为同页跳转。断链和无效锚点均为 0。代码块或反引号内的路径另作来源抽查。
- 从各票的「直接依赖」提取链接，并与计划索引逐行比对。局部拓扑层次为 #25 `{01,05} → 02 → 03 → 04 → 06 → 07`，#24 `01 → 02 → 03 → 04 → {05,06} → {07,08} → 09`，#21 `{01,02} → 03 → 04 → {05,07} → {06,08,09} → 10`。将批次正文所述的优先顺序、共享写入交接和 Mermaid 的跨 Change 边拆到具体票后，抽取的主路径图含 26 个节点、42 条边，无环。图的结构检查和票据开工条件的核对结果见 B07。
- 本地三份 Markdown 原始正文与对应 API JSON 的 `body` 一致（忽略首尾空白），评论均为 0。#25 原文 6 项验收覆盖到 P01–P42。#24 原文 8 项验收有 A1–A8 对应行，并有 C01–C24 和 L1–L11。#21 原文 43 个验收编号及正文逐字进入规格，计划 43 行按相同编号索引，B08 的实质偏差见 B02。
- 在基线用 `git cat-file` 核对各快照中指向 Huhu 的去重文件路径（#21 为 59、#24 为 21、#25 为 14），均存在。另抽查 31 个基线文件及相关符号，包括 `boot.ts:640,716,763,813`、`contributions.ts:153`、`workbench.tsx:56,311`、`dispatcher.ts:144,178`、`task-scan-occurrences.ts:124` 和三份 E2E spec。WS 过滤函数由 `web-share.ts:67` 传入 `ws-workbench.ts`，后者只声明和调用 `filterEvent`。拟新增或迁入的 `apps/web`、`packages/workbench-app`、`stable-principal.ts`、`plugin-preferences.ts`、`plugin-status.ts`、`web-host.spec.ts` 在基线均未出现。 [现有 Engine 装配](../../../../../../../apps/engine/src/boot.ts) · [基线工作台装配](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/apps/desktop/src/renderer/workbench.tsx)
- DeepSeek Harness 的 `841f76d3` 在本地。#21 的 9 个固定路径、#25 引用的 `packages/boot/plugin-manager/src/index.ts` 与 `apps/web/tests/preview-boot.e2e.ts` 在该对象树可读。Magpie 裸浅库可读 `700f4127`，缺 `a8371c0b`。Orca 与 T3 Code 已有本机检出或不同快照，所核对的本地对象库缺对应 `272f5641`、`6a00740f`。未找到 Cronicle `58594f35` 或 Kestra `61fba498` 的本机检出。正式规格与复用台账注明这些引用的核验边界。 [#21 复用](../feature_2026-12-05-issue-21-web-h5-unified-host/reuse.md) · [#24 复用](../feature_2026-12-05-issue-24-automations-refactor/reuse.md) · [#25 复用](../feature_2026-12-05-issue-25-plugin-default-enabled/reuse.md)
- `git diff --exit-code`、`git diff --cached --exit-code` 和基线至 `HEAD` 的差异检查均退出 0，跟踪文件无变化。审查前四个 Change 的文档与协作记录已经未跟踪。以开始时的全量状态清单和输入文件 SHA-256 为参照核对本轮增量。

## 双轴核对结果

**规格忠实度。** #25 的清单九格、Vault 显式覆盖、发现与执行分离、停用的跨入口证据均有票。#24 的两类计划、字段锁定、三个主业务链、现役消费者和规模样本均有归属。#21 的桌面 LAN、Linux headless、单公开端口、Web/H5、真实网络和发布矩阵均进入正式规格。行为冲突集中在 Web 凭据交换、Tool Key 管理边界、Automations 的持久化和恢复，以及 #24 对获准第三方来源承诺的执行入口。 [#25 规格](../feature_2026-12-05-issue-25-plugin-default-enabled/spec.md) · [#24 规格](../feature_2026-12-05-issue-24-automations-refactor/spec.md) · [#21 规格](../feature_2026-12-05-issue-21-web-h5-unified-host/spec.md)

**项目规范与跨 Change 契约。** 11 项默认矩阵一致。默认开启 `tasks`、`notes`、`automations`，显式关闭 `homecli`、`inbox`、`ledger`、`mail`、`safe`、`ssh`、`versioning`、`mcp`。新鲜 Vault 的组合试验需显式启用 Mail、homecli 或 MCP 及其独立授权。主体签名一致，`stablePrincipal(caller: Caller, subject: string): readonly [kind: string, subject: string]` 由 #21 01 在 `@huhu/contracts` 交付。#24 04 接入自己的持久意图和发生，#21 03 改 Dispatcher，#21 04 改 `boot.ts` 的存活 registry 查询。两份成员计划都列了非 Web 分支的顺序交接备选。应在派发时选定一条顺序。现有 `Caller` 类型在 contracts 内，可保持浏览器导入闭包。 [#25 D02](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md#d02-11-个内置插件的-defaultenabled-矩阵) · [#24 04](../feature_2026-12-05-issue-24-automations-refactor/tasks/04-tasks-chain.md) · [#21 D03](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d03) · [Caller 定义](../../../../../../../packages/contracts/src/capability.ts)

三份成员计划和可见 UI 票均含 `dev-prototype` 固定指纹确认与 `zh-modern-web-guidance` search/retrieve。#25 03、#21 02/07 也明确覆盖机械前端变更。T3 的实际容器 820px 分界、抽屉回焦、工具条、三档密度、`DataTable`、CSS 层序与本地规范相符。前端两运行环境按本仓 Electron 44.9.1 所带 Chromium 和 Web Baseline/目标真机分开核对。成员与批次均采用实施者每次一个定向单测文件、Playwright 只写，Lead 串行跑 E2E、视觉、制品和最终套件。剩余的派发、原型负责人和资源摘要勘误见 B07、N05。 [设计系统](../../../../notes/context/design-system.md) · [T3 验收基线](../feature_2026-12-04-t3-ui-design-system/spec.md) · [批次计划](program.md)

## 阻塞缺陷 Blocking

1. **B01 · 规格忠实度 · #21 的登录路径会与双凭据拒绝规则相撞。** `decisions.md:54,61,110–117` 和 `spec.md:49,54–56,68` 要求同源 POST 以 Bearer 提交 Web Key，同时有 session cookie 与 Bearer 就统一 400。已有 HttpOnly cookie 的浏览器打开另一条 Key 链接，或重启、撤销后浏览器仍持旧 cookie 时，同源登录请求可自然携带两者，直接按 D04 会走拒绝路径。现有邀请交换 handler 直接读取 Bearer 并设置 cookie，和工作台认证分开。将双凭据拒绝明确限定在可选择工作台/Tool 身份的业务入口。`POST /api/v1/session` 先校验同源，仅用 Web Key 建立会话，单独写清有效旧会话、失效 cookie 及 Key 切换的行为。03/04 增加有效 cookie、重启后的旧 cookie、另一 Key 链接与业务入口双凭据拒绝四类回归。 [#21 D02/D04](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md) · [#21 规格](../feature_2026-12-05-issue-21-web-h5-unified-host/spec.md) · [基线会话路由](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/packages/kernel/src/server/web-session-http.ts)

2. **B02 · 规格忠实度 · #21 给 Tool 调用者保留了 Issue 要求拒绝的 Key 管理入口。** 原文 `source/issue-21.md:250–255,520` 要求管理能力 `exposable:false`，B08 明定 Tool 身份不可调用。规格 `spec.md:54,128`、D02 第 8 条、03 的第 14 行仍允许 Tool 用 `access.keys.list` 查自身，计划 B08 第 82 行只验证禁止枚举其他 Key。实际基线 `system.ts:277–286` 正是旧版可暴露的 list 行为。按原文将 list、create、revoke 都限定到授权工作台与本机 control，B08 对 Tool 逐一验拒绝。如需自查元数据，应先取得用户对新范围的决定。 [#21 原文](../feature_2026-12-05-issue-21-web-h5-unified-host/source/issue-21.md) · [#21 03](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md) · [#21 计划](../feature_2026-12-05-issue-21-web-h5-unified-host/plan.md) · [基线能力](../../../../../../../packages/kernel/src/capabilities/system.ts)

3. **B03 · 项目规范与交付边界 · #24 的 SQLite 同时缺了只读入口和数据包归属。** D10 第 193–195 行与 02 第 14 行把权威库落到 `<stateDir>/automations/automations.sqlite`，03 第 23 行要求只读 Vault 查原记录。基线 `vault.ts:113,170–190` 在真实 `.huhu` 不可写时改用 scratch，直接沿用 `stateDir` 得不到原库。另一方面，数据包 `package.ts:33–60,81–88` 会遍历 `.huhu` 下未排除的文件，该库及其日志伴随文件可进入 #21 08 的共享导出路径。恢复向新的物理 Vault 导入计划、领取与效果会触及 D10 的本机执行边界。02/03 应指定真实只读库的位置、只读打开与无库状态，核对只读模式从不创建或领取；由 #24 明确生产库及伴随文件的数据包排除或受控备份契约，#21 08 复用该契约。回归覆盖真实目录不可写、解包到另一物理目录和正在写入时的导出。 [#24 D10](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d10-计划存储位置与旧规则文件) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 03](../feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md) · [Vault 打开](../../../../../../../packages/vault/src/vault.ts) · [数据包实现](../../../../../../../packages/vault/src/package/package.ts)

4. **B04 · 规格忠实度 · #24 缺获准第三方插件的正向注册路径。** `source/issue-24.md:108` 要求获宿主许可的第三方来源走注册、权限、注销和历史流程。D01 第 42 行和 `spec.md:149` 排除外部 HTTP 回调传输，02 第 13、20 行只安排校验 `automations.register` 和拒绝未授权外部插件，09 第 13 行只安排在测试插件的 setup 登记。基线的已安装外部扩展通过子进程和描述符绑定执行（`external.ts:347–351,426,523`），文档未指明它怎样到达只在 Kernel 内存在的 `useService` 和处理器句柄。用实际支持的外部扩展入口明确注册、执行/inspect、卸载和授权撤销的归属，并在 02/09 加一个获准启停的正向用例。若只交付进程内注册，先把范围差异写入决策并请用户确认。 [#24 Issue](../feature_2026-12-05-issue-24-automations-refactor/source/issue-24.md) · [#24 D01](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d01-动作注册与生命周期归属) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md) · [基线外部插件宿主](../../../../../../../packages/kernel/src/plugins/external.ts)

5. **B05 · 规格忠实度 · #24 的恢复决定把查询无结果当成可重送条件。** D05 第 146 行用“无结果且幂等”允许再送，规格第 54 行、设计第 164 行和 03 第 15 行要求“查明未受理且原键幂等”。临时不可查、超时与确定未受理可以得到一样的空结果。修订 D05 并在 `inspect` 契约与 03/05 验收上写明三类结论：已受理、可证明未受理、待核实。同原键重送的前提与正式规格一致。用已提交但回执暂不可查的样本核对保持原 ID 与零次再次递交。 [#24 D05](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d05-时间dst错过窗口与崩溃恢复) · [#24 规格](../feature_2026-12-05-issue-24-automations-refactor/spec.md) · [#24 03](../feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md) · [#24 05](../feature_2026-12-05-issue-24-automations-refactor/tasks/05-mail-chain.md)

6. **B06 · 项目规范 · 兼容策略被列成当前实施开关。** #25 D01 第 33–44 行正确记录 Issue 第 71 行与根规则冲突，但计划第 7、64 行和批次第 40 行仍把一次性旧偏好读取/迁移列作本批次改选分支。#24 原文第 21、128 行本就允许无兼容替换，D02/D13 保持删除、保全业务文件与重建，批次表却把 D13 和 #25 K1 合列为同一种冲突。#21 D02 第 51–52 行已把必填用途和拒绝旧格式落成硬约束。统一当前可派发范围，#25 的旧样本只验拒读、重新配置与保全，#24 核对升级说明和旧结果领域回查，#21 核对旧 Key 配置的明确结果。若后续用户明确改变项目政策，再另行更新授权和受影响票据。 [根规则](../../../../../../../AGENTS.md) · [#25 D01](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md#d01-未发布阶段不做兼容旧-vault-直接替换为新偏好格式) · [#25 计划](../feature_2026-12-05-issue-25-plugin-default-enabled/plan.md) · [#24 D13](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d13-已发布标签与不兼容切换) · [#21 D02](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d02) · [批次计划第 40 行](program.md)

7. **B07 · 项目规范 · 批次写入顺序与票据的开工、接线条件没有同一处可执行定义。** `program.md:60–78,83–90` 列出 #25→#24→#21 的 `boot.ts` 写入顺序，#25 04 后 #24 才能接线；#24 02 第 5、16 行将 #25 产出只列为核对，#21 04 第 5–15 行只列本 Change 的 03，未给 #24 结束 `boot.ts` 写入的明确前置产物。#21 02 第 7 行等待 #25 首屏过滤，批次图则等待含 05–07 的完整 UI/回归组。#21 03 第 17 行受 #25 07 的 E2E 写入约束，自己的依赖段没有该交接。#24 08 与 #21 P1/P2 已设原型门禁，批次第 48–56 行未给这些原型确认指定产出方和启动入口。把纯契约/无冲突准备、共享文件接线、最终联验分别写入受影响票及批次图，标明 #25 与 #24 的 `boot.ts` 交接提交、#25 07 完成后的 spec 接手和原型负责人。启动顺序统一写清内置协调/动作注册、私有回环、外部运行协调、公开 Host 的真实阶段。外部已获准的动作注册随外部作用域建立。 [批次计划](program.md) · [#25 计划](../feature_2026-12-05-issue-25-plugin-default-enabled/plan.md) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#21 02](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/02-standalone-web-assembly.md) · [#21 03](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md) · [#21 04](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md)

## 建议修订 Non-blocking

1. **N01 · 把八个共享诊断与两个展示诊断写成显式投影。** #25 D07 第 155 行写「Automations 只消费 `plugin-disabled`」，#24 第 33 行和 02 第 16 行随后要求详情透传八项，#21 第 70 行引用完整插件投影。八项值逐一一致。把 `blocked / plugin-disabled` 标为计划调度判据，八项标为来源详情可呈现的诊断，并写清 `awaiting-activation`、`cleanup-unconfirmed` 在非插件中心消费者是省略还是呈现通用不可用说明。按 #25 原优先表测试清理未确认时调度仍拒绝，工作台贡献过滤仍遵循 #25 的等待态规则。 [#25 规格第 43–57 行](../feature_2026-12-05-issue-25-plugin-default-enabled/spec.md) · [#25 D07](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md#d07-pluginslist-统一投影与首屏不闪现) · [#24 规格](../feature_2026-12-05-issue-24-automations-refactor/spec.md) · [#21 规格](../feature_2026-12-05-issue-21-web-h5-unified-host/spec.md)

2. **N02 · 固定工作台迁移的文件落点和两份共享 spec 的交接。** 批次第 88–90 行及 #21 02 第 11 行应点明基础 `packages/workbench/src/contributions.ts` 留在原包，随 `workbench.tsx` 移动的是其消费者 `PluginFilter`、App 装配与 `appearance.bindVault`。保留双方约定的 `web-share.spec.ts → web-host.spec.ts` 和全量断言，增加 #25 07 在 `automation-center.spec.ts` 加入的 P36 向 #24 09 的接手记录，便于其改写既有场景时保留停用零投递判据。 [批次计划](program.md) · [#21 02](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/02-standalone-web-assembly.md) · [#25 07 第 45–46 行](../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/07-fixtures-and-e2e-regression.md) · [#24 09 第 9 行](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md)

3. **N03 · 修正 #21 的漂移统计与上游路径归属。** `research.md:23–26` 的 189 提交、1,071 文件、总行数及 A/M/D/R 总量可复算。其第 25 行指定的 `apps packages plugins scripts` 范围，用同一 Git 对比得到 37 A、328 M、无 D/R，应修正「50 个新增」并明确路径过滤条件。59 个路径来自 Issue 的 Huhu 固定文件链接，D/M 属各自上游。第 194–198 行应直接注明 `packages/boot/plugin-manager/src/index.ts` 与 `apps/web/tests/preview-boot.e2e.ts` 属 DeepSeek Harness，`ThreadAutomationsPanel.tsx` 属 T3 Code，独立 `apps/web` 是 #21 拟建。第 187 行补 #24 的 `boot.ts` 接线归属。 [#21 调研](../feature_2026-12-05-issue-21-web-h5-unified-host/research.md) · [#21 复用](../feature_2026-12-05-issue-21-web-h5-unified-host/reuse.md) · [#24 规格第 13 行](../feature_2026-12-05-issue-24-automations-refactor/spec.md)

4. **N04 · 交代默认矩阵变更和按需硬依赖对下游的效果。** 批次第 41 行、#25 计划第 7 行把 K2 改选影响限于 01/07。若调整 `automations` 或 `mcp`，#24 全新 Vault 演示、#21 的 CLI/MCP 实测和批次旅程的前置或预期都需核对，按最终矩阵更新。#25 D06 第 120、133–138 行还应明确父插件硬依赖一个期望已开但尚未按需触发的插件时的结果，覆盖没有单独可达触发能力时作者应采用的声明方式。 [批次计划](program.md) · [#25 计划](../feature_2026-12-05-issue-25-plugin-default-enabled/plan.md) · [#25 D06](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md#d06-依赖不绕过开关按需激活的语义) · [清单契约](../../../../../../../packages/contracts/src/plugin-manifest.ts)

5. **N05 · 补齐批次摘要中的重负载门槛和现有资源治理入口。** `program.md:104–107` 的 20 GiB 列表漏了独立开发服务器，运行中停工作条件漏了 OOM 告警。根规则及 #21 计划第 117 行均已明确。批次只需补完整或直接引用根规则。若 `verify.lock` 是实际协调入口，给出已存在的位置和使用约定。本次只读检查以根规则为依据。 [批次计划](program.md) · [#21 计划](../feature_2026-12-05-issue-21-web-h5-unified-host/plan.md) · [根资源限制](../../../../../../../AGENTS.md)

## 待用户确认项

- **#25 K2**。确认十一项推荐默认值。#25 K1 和 #24 D13 的现行可执行口径是无兼容切换，可另确认重建说明的对象与内容。 [#25 决策](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md) · [#24 决策](../feature_2026-12-05-issue-24-automations-refactor/decisions.md)
- **#24 D03/D10**。确认 SSH 每监控面板或每目标实例、专注是否走公开用户计划，以及用户计划是否要随 Vault Git 同步。若考虑缩小第三方动作接入范围，一并确认 B04 的变更。 [#24 D03](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d03-现役消费者分类定案) · [#24 D10](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d10-计划存储位置与旧规则文件)
- **#21 D02/D05/D07**。确认是否调整 24 小时、每 Key 16、全实例 256 和两档限流的推荐值（批次第 44 行应补全实例 256 之外的全局每分钟失败 120 次）；确认 Linux 凭据初始化方式与 Web Mail OAuth 的 HTTPS/自备客户端条件。 [#21 决策](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md) · [批次计划](program.md)
- **可见界面确认与实施授权**。#25 05、#24 08 以及 #21 P1/P2 对应的 UI 要有可访问原型与固定指纹的用户确认。当前没有这些确认记录，后端可按具体依赖安排，整批开始实施须由用户授权。 [批次计划第 15、48–56 行](program.md)

## 未运行与未验证项

- 本轮未运行单测、E2E、lint、全仓类型检查、构建、打包、签发或实际部署。真实 LAN/HTTPS、桌面与 H5 真机、MCP/CLI、SMTP 回执、自动化崩溃恢复、规模、Linux 包和三平台制品均待相应候选版取证。
- 未制作或运行原型，未验视觉、键盘、读屏与捆绑 Chromium 运行行为。本轮核对的是规格、门禁及其源码依据。
- 未联网复取 GitHub Issue 或拉取缺失的固定上游提交。快照一致性限本地 Markdown 与 JSON，缺失上游的复刻符号、行为和行号仍待固定对象验证。没有用同名文件或其他 HEAD 替代这些版本的证据。
- 本轮的六个批次组合旅程均为验收计划。`check-evidence.mjs` 的通过只证明当前报告目录结构符合预期。

## Round 1 结论（历史）

**修订阻塞缺陷后通过。** 本轮发现 7 项阻塞缺陷、5 项建议修订。Lead 可按 B01–B07 修订文档和对应票，再以新文档版本复核受影响的契约与依赖。

## 复核记录（Round 2）

2026-12-05，沿用 `main@b391f0a6993dc616db1ba985c9532411cac8a6f2` 和独立 Codex Sol High 会话。上文保留首轮发现和当时的位置。以下位置对应第二轮收到的修订稿。 [派发单](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/task02.md)

### B01–B07

| 编号 | 状态 | 复核证据 |
| --- | --- | --- |
| B01 | **已闭环** | D02/D04、设计和规格将双凭据 400 限定为三个 Capability 业务入口。登录 POST 校验同源与 Web Key Bearer，忽略失效 cookie，签发成功才吊销被替换的有效会话并覆盖 cookie。03 第 22 行明确四种回归，04 第 22 行在直连和反代入口核对。 [#21 D02](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d02) · [#21 D04](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d04) · [#21 设计](../feature_2026-12-05-issue-21-web-h5-unified-host/design.md) · [#21 规格](../feature_2026-12-05-issue-21-web-h5-unified-host/spec.md) · [#21 03](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md) · [#21 04](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md) |
| B02 | **已闭环** | D02 第 8 条、规格第 54 行、计划 B08 和 03/04 统一将 `list/create/revoke` 全部设为 `exposable: false`，Tool 身份逐项验拒绝。旧的 list 自查只存在于基线能力，三个新能力的文档未延用该行为。 [#21 D02](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d02) · [#21 规格](../feature_2026-12-05-issue-21-web-h5-unified-host/spec.md) · [#21 计划](../feature_2026-12-05-issue-21-web-h5-unified-host/plan.md) · [#21 03](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md) · [#21 04](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md) |
| B03 | **残留问题** | 真实库路径、缺库空视图、零创建/领取、共享 `localState` 排除及热写导出/异目录解包均已落盘。只读打开与 WAL 的组合还有一项必须定清的运行边界，见下文。 [#24 D10](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d10-计划存储位置与旧规则文件) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 03](../feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md) · [#21 08](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md) |
| B04 | **残留问题** | D01、设计、规格和 02/09 都补了获准外部插件的子进程桥接与正向回归，停用、卸载、撤权有归属。现有 `runCommand` 的授权上下文仍缺生产创建入口，清单字段也缺解析写入归属，见下文。 [#24 D01](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d01-动作注册与生命周期归属) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md) |
| B05 | **已闭环** | D05 第 146 行、设计的 `InspectResult`、规格第 54 行、03 和 05 均区分 `accepted`、`confirmed-not-accepted`、`unknown`。查询失败、超时或空结果保留原引用、待核实且零重送。只有可证明未受理且原键幂等才允许同键重送，Mail 未知状态的整封零投递与逐收件人重试分别取证。 [#24 D05](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d05-时间dst错过窗口与崩溃恢复) · [#24 设计](../feature_2026-12-05-issue-24-automations-refactor/design.md) · [#24 规格](../feature_2026-12-05-issue-24-automations-refactor/spec.md) · [#24 03](../feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md) · [#24 05](../feature_2026-12-05-issue-24-automations-refactor/tasks/05-mail-chain.md) |
| B06 | **残留问题** | 批次、topic、#24 D13 和 #25 D01/P42/02 已把直接替换定为本批次规则。#25 04 仍明确给历史选择留了 K1 改选后的实施分支，见下文。 [批次第 40 行](program.md) · [协作主题第 58–59 行](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md) · [#25 04](../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/04-external-install-and-trust.md) |
| B07 | **残留问题** | `boot.ts` 七阶段、#24 02 接 #25 04、#21 04 接 #24 07、#21 02 接 #25 03、#21 03 的 spec 改名接 #25 07 已进入正文及对应票。两成员原型均由 Lead 在契约冻结后指派，写 `prototype/` 与 `prototype-review.md`。首波 #25 05 的图文矛盾仍会影响派发，见下文。 [批次第 48–97 行](program.md) · [#24 计划](../feature_2026-12-05-issue-24-automations-refactor/plan.md) · [#24 08](../feature_2026-12-05-issue-24-automations-refactor/tasks/08-workbench-ui-and-source-views.md) · [#21 计划](../feature_2026-12-05-issue-21-web-h5-unified-host/plan.md) · [#21 09](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/09-deep-links-and-h5.md) |

### 剩余阻塞及解除条件

1. **B03 · 只读 Vault 与 WAL 的打开前提。** #24 `design.md:151` 规定用 `{ readOnly: true }` 直接打开原库，02 第 23 行同时以 WAL 状态验证导出。SQLite 的 WAL 模式在目录不可写且缺少可读的 `-wal/-shm` 时，普通只读连接不能保证打开，例如正常关闭最后一个连接后伴随文件已清除。02/03 需要明确采用的日志模式和只读打开约束，并覆盖目录不可写、已存在真实库、伴随文件未保留的组合。若选 WAL，定义可支持的源状态和可诊断的失败；只在可证明库不会变化的场景使用不可变打开。#21 08 第 16 行已链接排除契约，在该票的验收段补出真实热写导出及解包跨物理目录的断言，承接 #24 02 的只读验证。 [#24 设计](../feature_2026-12-05-issue-24-automations-refactor/design.md) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#21 08](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md) · [SQLite WAL 的只读打开条件](https://sqlite.org/wal.html#read_only_databases)

2. **B04 · 外部定时动作缺少 Dispatcher 授权入口。** #24 D01 第 42 行、设计第 53 行和 02 第 9、13 行把动作桥接到 `runCommand(host, ...)`。基线 `external.ts:346–351,426–448` 中 `runCommand` 的上下文由 Dispatcher 的能力调用产生，并在返回时经 `assertCommandCurrent` 重查。在 `dispatcher.ts:323–341,527`，调用和子步骤依赖 Dispatcher 内部已经登记的当前命令上下文。作用域服务获得真实插件 ID 和 grants 仍无法直接满足该约束，调度、预览和重启后的核对都要有明确的准入路径。02 需指定以哪个受信身份和命令描述经 Dispatcher 建立对应上下文，并保持当前依赖、权限、撤销、输入输出及只读预检约束。同时指定 `packages/contracts/src/plugin-manifest.ts:27–47` 的 `contributes.automationActions` 为拟新增的解析字段及唯一写者，现有 Zod 对象会剔除未声明字段。02/09 的正向用例需走实际清单安装与一次定时触发、一次恢复核对，而非直接调用 in-process fixture。 [#24 D01](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d01-动作注册与生命周期归属) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md) · [基线外部扩展宿主](../../../../../../../packages/kernel/src/plugins/external.ts) · [基线 Dispatcher](../../../../../../../packages/kernel/src/dispatcher.ts) · [基线清单解析](../../../../../../../packages/contracts/src/plugin-manifest.ts)

3. **B06 · #25 外部安装票仍给迁移分支保留了实施路径。** 04 第 21 行仍写「K1 明确改选后才处理来源可辨的历史选择」。07 第 5 行与规格第 82 行也继续笼统指引 K1/K2 改选，简报第 75 行将迁移策略列为待决。删除 04 的历史读取指令，将 07、规格的索引和简报分别指向已经固定的 K1 升级说明和可调整的 K2 矩阵。 [#25 04](../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/04-external-install-and-trust.md) · [#25 07](../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/07-fixtures-and-e2e-regression.md) · [#25 规格](../feature_2026-12-05-issue-25-plugin-default-enabled/spec.md) · [#25 简报](../feature_2026-12-05-issue-25-plugin-default-enabled/brief.md) · [根规则](../../../../../../../AGENTS.md)

4. **B07 · 首批前沿与批次图给 #25 05 两种启动顺序。** 批次第 17–22、54 行和 #25 计划第 19 行允许 05 独立先行，Mermaid 第 66 行把 05 放进只能在 #25 04 后开始的组。将 05 画成独立起点，固定指纹确认与 04 产出的安装接口分别收敛到 06/07。第 60 行的整体顺序应限定于共享接线及最终集成，以免覆盖第 95 行允许 #21 02 在 #25 03 后接手的顺序。第 15 行当前状态也应以本轮复核结果更新。 [批次计划](program.md) · [#25 票据 DAG](../feature_2026-12-05-issue-25-plugin-default-enabled/plan.md#票据与依赖-dag)

### N01–N05

| 编号 | 状态 | 复核证据 |
| --- | --- | --- |
| N01 | **已闭环** | #25 D07 第 156–158 行、#24 D01 第 46 行和批次词表行一致区分八项诊断与计划阻断理由。`cleanup-unconfirmed` 继续阻断调度、不显示贡献、给通用不可用说明。`awaiting-activation` 保留贡献入口，省去其他消费方的未运行告警。#21 继续从同一 `plugins.list`、Dispatcher 和授权配置取结果。 [#25 D07](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md#d07-pluginslist-统一投影与首屏不闪现) · [#24 D01](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d01-动作注册与生命周期归属) · [#21 规格第 70 行](../feature_2026-12-05-issue-21-web-h5-unified-host/spec.md) · [批次](program.md) |
| N02 | **已闭环** | #21 02、成员计划和批次明确 `contributions.ts` 留在工作台基础包，迁移 `PluginFilter`、`WorkbenchApp` 与 `appearance.bindVault`。#25 07 的 P36 由 #24 09 接手保留，P40 由 #21 03 随 spec 改名保留。 [#21 02](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/02-standalone-web-assembly.md) · [#25 07](../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/07-fixtures-and-e2e-regression.md) · [#24 09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md) |
| N03 | **残留问题，非阻塞** | #21 调研第 25、187、196–197 行已修正，复算为 A 37 / M 328 / D 0 / R 0。D10 第 216 行还把 `plugins/automations/src/ui/ThreadAutomationsPanel.tsx` 称为上游 URL 路径。#24 原始固定引用的文件只有 `apps/web/src/components/chat/ThreadAutomationsPanel.tsx`，本地 T3 Code 旁证亦为该路径。删除 D10 多出的路径，并在调研第 191 行补 #24 新增外部动作桥接后与 #25 顺序共写 `external.ts`。 [#21 调研](../feature_2026-12-05-issue-21-web-h5-unified-host/research.md) · [#21 D10](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d10) · [#24 原文第 183 行](../feature_2026-12-05-issue-24-automations-refactor/source/issue-24.md) |
| N04 | **已闭环** | K2 对 `automations/mcp` 的改动需联动三处验收前置。D06 第 139 行与规格第 30 行明确 `vault-open` 父插件等待按需依赖、显示 `dependency-disabled`，待合法调用激活依赖后再协调父插件。缺少独立可达触发器时作者应声明 `vault-open`。 [#25 D06](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md#d06-依赖不绕过开关按需激活的语义) · [#25 规格](../feature_2026-12-05-issue-25-plugin-default-enabled/spec.md) · [批次第 41 行](program.md) |
| N05 | **已闭环** | 批次第 44、111–112 行已补每分钟 120 次全局失败限流、独立开发服务器 20 GiB、OOM 停止和 `temp/dev/verify.lock` 的历史依据。锁路径由 Git 忽略。 [批次计划](program.md) · [Issue #22 归档计划第 66、68 行](../feature_2026-12-04-t3-ui-design-system/plan.md) |

### Round 2 程序化复验

| 范围 | Markdown 份数 | 本地引用 | 带锚点引用 | 票据及依赖 |
| --- | ---: | ---: | ---: | --- |
| #25 | 16 | 245 | 81 | 7 票、11 条局部边 |
| #24 | 18 | 238 | 78 | 9 票、12 条局部边 |
| #21 | 19 | 253 | 160 | 10 票、13 条局部边 |
| 批次（含修改前审查报告） | 2 | 115 | 12 | Mermaid 17 节点、21 条边，无环 |
| 协作 `topic.md` | 1 | 0 | 0 | 不适用 |
| **收到修订稿合计** | **56** | **851** | **331** | **26 票均与计划 1:1** |

- 同首轮用 `remark-parse` 与 `remark-gfm`。收到的修订稿断链、无效锚点均为 0。附入本节后复扫 56 份文档、916 处本地引用（含 343 处锚点），断链与无效锚点仍为 0。三份局部图无环，按实际票据拆入八条跨 Change 交接边后为 26 节点、44 条边，仍无环。B07 的首批前沿冲突属于调度口径。
- 任务单指定的 `.agents/skills/dev-plan/scripts/check-evidence.mjs` 路径在本次基线不存在，三次调用均报 `MODULE_NOT_FOUND`（进程退出码 126）。补跑仓库检查实际引用的 `.agents/skills/dev-verify/scripts/check-evidence.mjs`，三个成员均退出 0、各报告 0 份同名报告，且没有 `evidences/` 或根 `evidence.md`。根 `node scripts/check-development-evidence.mjs` 退出 0，输出 23 项变更、529 对票据和报告。根脚本从 `git ls-files` 取范围，本轮未跟踪成员由前三次独立调用覆盖。 [成员校验脚本](../../../../../../skills/dev-verify/scripts/check-evidence.mjs) · [根检查脚本](../../../../../../../scripts/check-development-evidence.mjs)
- `git diff --exit-code` 与 `git diff --cached --exit-code` 均退出 0。基线以 Git 对象核对了 `external.ts` 的 `entry/runCommand`、`dispatcher.ts` 的上下文登记、`vault.ts` 的 scratch 路径、`package.ts` 的 `localState`、基础 `contributions.ts` 与 Mail Outbox 的 `status`。本轮没有运行构建、打包、单测、E2E 或真实业务验证。

## 第二轮结论

**修订阻塞缺陷后通过。** 第二轮确认 B01、B02、B05 及 N01、N02、N04、N05 已闭环。B03、B04、B06、B07 仍需修订，N03 有一处非阻塞的路径证据残留。以上结论适用于目前的文档版本。

## 第三轮独立复核

本轮复核三项成员 Change 的全部文件和批次计划，共 57 件。按任务约定以仓根相对路径排序，逐件拼接 UTF-8 路径、NUL 和文件 SHA-256 原始字节，计算得到 `ca8ef505035a324120301c940d620c3dee35fa0ff1b4748cffb7c15e43d6b1c4`。源码基线与工作树 `HEAD` 均为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`。`HC_TERMINAL_ID=t2cq` 与清单中的 `t2cq / task01.md / active` 一致。候选指纹不含审查和协作记录。 [派发任务](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/t2cq/task01.md) · [清单](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv) · [上一轮回执](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/report02.md)

### 规格轴

**B04 · 生产入口已补齐，同键恢复和只读保证的范围仍需修订。** 基线 `plugin-manifest.ts:27–47` 在 `contributes` 中解析 `commandDescriptors`。`external.ts:248–255` 调 `PluginManifestSchema.safeParse` 并对照 `PERMISSION_TABLE` 检查请求权限。命令描述器也按清单 owner 绑定 `extensions.<id>.<commandId>`，并记录包与命令修订、依赖和输入输出 schema。#24 D01、设计和 02 现已指定 `contributes.automationActions` 的解析写者、空能力映射的 `automations.register` 及宿主内部 Dispatcher 入口。这样可以复用 `run` 的准入和输入解析、`execute` 的上下文登记、绑定 handler 的 IPC、子步骤声明/当前授权/读写检查及返回时的命令和输出检查。普通调用保留现有准入。预检由 PlanService 检查真实调用者，执行和恢复检查计划 owner、目标及修订。Dispatcher 的父命令意图绑定 Vault/扩展稳定主体和同一发生的 `operationRef`，计划创建者和 Web Key 的回执归属继续遵循共享主体契约。停用、撤权、卸载和换代的即时失效有实现归属，09 也要求在途撤权后不能报告确认成功。02 有真实安装和命令接线验收，03 接同一包验证时钟与恢复，09 覆盖真实到点和领域已受理后的重启核对。 [清单解析](../../../../../../../packages/contracts/src/plugin-manifest.ts) · [授权表](../../../../../../../packages/kernel/src/permissions.ts) · [命令描述](../../../../../../../packages/kernel/src/plugins/command-descriptors.ts) · [外部宿主](../../../../../../../packages/kernel/src/plugins/external.ts) · [Dispatcher](../../../../../../../packages/kernel/src/dispatcher.ts) · [#24 D01](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d01-动作注册与生命周期归属) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 03](../feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md) · [#24 09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md)

- **同键恢复缺少与 Dispatcher 回执状态的约定。** #24 设计第 146–148、178 行和 03 第 15、22 行允许经领域核实未受理且声明幂等的动作沿原 `operationRef` 重送。若 Engine 在 Dispatcher 落下父命令 `accepted` 后、领域受理前退出，重启后领域 `inspect` 可以证明未受理，但 Dispatcher 第 245–256 行仍对已有 `accepted` 返回待核实，对已落盘的 `unknown` 复用原结果。现有 `OperationReceipts.resume` 只接收 `paused`。因此只重建相同 Vault/插件 subject 并传回同一意图键，无法让此分支进入原命令与子步骤。解除条件是在设计及 02/03/09 明定此类外部命令不可重送时的结果，或定出受限的同键恢复规则及唯一写者。若支持重送，保留原 owner、父操作 ID、输入/修订摘要与步骤键，补测父意图已受理但领域尚未受理和领域已受理两个断点。09 现有断点只覆盖后者。普通调用和无法证明未受理的情况继续沿现有待核实语义。 [#24 设计](../feature_2026-12-05-issue-24-automations-refactor/design.md#外部扩展命令如何进入调度) · [#24 D05](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d05-时间dst错过窗口与崩溃恢复) · [Dispatcher 持久意图](../../../../../../../packages/kernel/src/dispatcher.ts) · [Dispatcher 命令意图归属](../../../../../../../packages/kernel/src/dispatcher.ts) · [持久回执状态](../../../../../../../packages/kernel/src/operation-receipts.ts)
- **读阶段的零写入需要标明约束在哪一层生效。** 扩展脚本以本机用户权限运行，激活时拿到 `dataDir`，预检、执行和核对共用同一 Node 子进程。`read / read-only` 和子步骤授权可以约束经 Engine 委托的访问。`host-script.ts` 第 12–17、56–71 行显示，处理函数仍拥有扩展进程自身的权限。`spec.md` 第 30–31 行与 02/09 的“零写入”应明确 Engine 能强制保证的边界，以及受信扩展的预检/核对处理器必须遵守的无副作用契约。验收用真实安装包断言写子步骤被拒、领域状态和计数不变。若要求宿主强制覆盖扩展自身的直接 I/O，则设计与票据也须提供对应隔离证据。当前未观察到实际写入，此处是契约与验证缺口。 [扩展进程脚本](../../../../../../../packages/kernel/src/plugins/host-script.ts) · [进程装配](../../../../../../../packages/kernel/src/plugins/external.ts) · [子步骤读写守卫](../../../../../../../packages/kernel/src/dispatcher.ts) · [扩展作者指南](../../../../../../../skills/huhu-dev/references/external-commands.md) · [#24 规格](../feature_2026-12-05-issue-24-automations-refactor/spec.md#动作注册与来源可用性)

**B01、B02、B05 · 原发现维持闭环。** #21 D02/D04、03/04 保留同源 Web Key 交换、替换或忽略旧 cookie 与业务入口的双凭据拒绝。Tool 对 list/create/revoke 各验拒绝。#24 D05 与 03/05 仍将查询失败和无法证明的结果归为待核实，沿原引用且零重送。B04 的残留涉及外部命令父回执与领域核对的衔接。 [#21 决策](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md) · [#21 03](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md) · [#21 04](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md) · [#24 D05](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d05-时间dst错过窗口与崩溃恢复) · [#24 05](../feature_2026-12-05-issue-24-automations-refactor/tasks/05-mail-chain.md)

### 项目规范和跨 Change 契约轴

**B07 · 首波、原型及源码写者已对齐，仍缺整合候选与测试包交接条件。** 批次图有 26 个票节点、46 条边，成员边分别为 #25 的 11 条、#24 的 12 条、#21 的 13 条，另有 10 条跨 Change 边。四个无入边节点是 #25 01、#25 05、#24 01、#21 01。#25 05 与 #25 04 在 06 汇合。#24 01 和 #21 01 冻结后由 Lead 分别指派原型，固定指纹确认约束 #24 08 及 #21 P1/P2 对应 UI。清单由 #25 01 交 #24 02，`external.ts` 依 #25 02→04→#24 02 交接，Dispatcher 依 #25 03→#24 02→#21 03 交接。后两段可由图上的 #25 03→04→#24 02→#21 03 兑现。`boot.ts` 的交接提交、私有回环先于外部协调及公开监听、基础贡献表留在原包、P36/P40 接手均已写明。 [批次图与交接](program.md#顺序与跨-change-写入归属) · [#25 计划](../feature_2026-12-05-issue-25-plugin-default-enabled/plan.md) · [#24 计划](../feature_2026-12-05-issue-24-automations-refactor/plan.md) · [#21 计划](../feature_2026-12-05-issue-21-web-h5-unified-host/plan.md) · [#21 03](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md) · [基线启动装配](../../../../../../../apps/engine/src/boot.ts)

- **最终验收可早于 #24 的整合交付。** 图和 #21 10 票首列只等待 #21 06/08/09。其 `boot.ts` 路径等到 #24 07，但 07 与 #24 08 可并行，#24 09 还需后接 08 与 07。因此目前可在 #24 工作台或综合测试尚未合入时到达 #21 10，而 10 第 13 行要求三个 Change 已整合的单一 SHA。解除条件是在票与批次图或明确的候选冻结门禁中，把 #24 08/09 的实际合入产物列为 #21 10 正式取证的前置。可提前准备的成员检查继续按当前依赖开展，#24 09 中依赖 #21 认证的跨项实测仍在批次候选上补齐。 [批次图](program.md#顺序与跨-change-写入归属) · [#21 10](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/10-integration-cleanup-and-acceptance.md) · [#24 09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md)
- **外部测试包的首次写者需落到前置票。** #24 02 第 21–22 行交同一可安装包及受控回执给 03，03 第 25 行依该包完成重启。09 第 9 行又声明拥有测试用已安装外部扩展。将最小包与受控回执的首次写入、交付路径及版本明确归于 02，03 消费，09 接手扩展和整合验证，或在 09 的提前准备段显式交接可用的包给 02。这样 02 的独立验收有确定输入。 [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 03](../feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md) · [#24 09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md)

**B03 · 已闭环。** `Vault.open` 在真实 `.huhu` 不可写时可能将 `stateDir` 指向 scratch，当前 D10、设计和 02/03 明定从 `vault.root` 定位。可写连接核对 `journal_mode=DELETE`，只读正常加锁并查询干净库。只有真实缺库返回空视图。热日志待恢复、异常 WAL、权限或损坏均显示错误，保全文件。设计要求在可能创建 WAL 伴随文件前识别 WAL，恢复留到取得可写 Vault 所有权之后。SQLite 也区分活动写事务留下的 rollback journal 与需要回滚的热日志。02/03 以真实不可写目录和文件校验原行、原字节及零建库、零领取、零递送。基线 `package.ts:37–50,83,204` 的 `localState` 同时用于枚举、计算条目和解包恢复。02 扩展这一处过滤，02 与 #21 08 都要求在真实 `-journal` 持续存在时验证 ZIP、清单和异目录恢复，同时验证含本机条目的输入包及业务哨兵。03 验证只读与取得写权后的恢复。 [Vault 路径](../../../../../../../packages/vault/src/vault.ts) · [数据包过滤](../../../../../../../packages/vault/src/package/package.ts) · [解包恢复](../../../../../../../packages/vault/src/package/package.ts) · [SQLite 热日志](https://www.sqlite.org/lockingv3.html#dealing_with_hot_journals) · [#24 D10](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d10-计划存储位置与旧规则文件) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 03](../feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md) · [#21 08](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md)

**B06 · 已闭环。** 逐份核对 #25 简报、调研、复用、决策、设计、规格、计划与 01–07。根规则及 D01/P42 固定采用新偏好格式和显式选择。02、04、07 已统一为旧偏好不参与取值、保全包和授权、由用户重新配置，04 的历史选择分支已移除。格式诊断同时适用于任意不支持或损坏输入，旧样本用于验证拒读与保全。K1 只核对升级说明，K2 才选择默认矩阵。原始 Issue 快照中的迁移要求及前两轮审查中的旧文字均保留其历史归属。 [项目指令](../../../../../../../AGENTS.md) · [#25 简报](../feature_2026-12-05-issue-25-plugin-default-enabled/brief.md) · [#25 调研](../feature_2026-12-05-issue-25-plugin-default-enabled/research.md) · [#25 D01](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md#d01-未发布阶段不做兼容旧-vault-直接替换为新偏好格式) · [#25 设计](../feature_2026-12-05-issue-25-plugin-default-enabled/design.md) · [#25 规格](../feature_2026-12-05-issue-25-plugin-default-enabled/spec.md) · [#25 计划](../feature_2026-12-05-issue-25-plugin-default-enabled/plan.md) · [#25 04](../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/04-external-install-and-trust.md) · [#25 07](../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/07-fixtures-and-e2e-regression.md)

**N03 · 部分闭环，尚有一处非阻塞勘误。** #21 D10、简报与调研 §4 已用 `apps/web/src/components/chat/ThreadAutomationsPanel.tsx`，与 #24 快照第 183 行及本地 T3 Code 旁证相符。调研第 192 行也已补 `external.ts` 的 #25 04→#24 02。DeepSeek Harness 两条路径在本地固定树 `841f76d3` 可读，运行时目录漂移复算 A 37、M 328、D 0、R 0。调研第 17 行摘要仍称 #24/#25 快照引用了 `plugins/automations/src/ui/ThreadAutomationsPanel.tsx`。将该处改成 §4 的 T3 Code 路径即可。`6a00740f` 与 Magpie `a8371c0b` 的固定树未在本轮取得。 [#21 调研](../feature_2026-12-05-issue-21-web-h5-unified-host/research.md) · [#21 D10](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d10) · [#24 Issue 快照](../feature_2026-12-05-issue-24-automations-refactor/source/issue-24.md) · [#25 Issue 快照](../feature_2026-12-05-issue-25-plugin-default-enabled/source/issue-25.md)

**N01、N02、N04、N05 · 维持闭环。** 受影响文档仍将八项诊断与调度阻断分开，保留清理未确认/等待激活语义和两份共享 spec 的断言。K2 变更仍联动下游前置，按需硬依赖仍等合法触发。批次保留全局失败限流、独立开发服务器的 20 GiB 门槛、OOM 停止及历史串行锁出处。 [批次计划](program.md) · [#25 规格](../feature_2026-12-05-issue-25-plugin-default-enabled/spec.md) · [#24 规格](../feature_2026-12-05-issue-24-automations-refactor/spec.md) · [#21 02](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/02-standalone-web-assembly.md)

### 证据限制

本轮使用只读文件、Git、符号检索、指纹和轻量计数，并查阅 SQLite 官方锁文档。SQLite 文件状态、扩展进程、授权撤销、恢复、副作用及真实浏览器表现均待实施候选实测。链接、结构、依赖与数据模式的批量检查由 Lead 统一运行。未运行产品单测、E2E、安装、构建、打包、服务或视觉验证。

## 第三轮结论

**修订后通过。** 第三轮确认 B03、B06 闭环，B04 的生产入口与 B07 的首波和共享文件交接已修正。B04 仍需明确外部动作的同键恢复与读阶段保证，B07 仍需补整合候选与外部测试包的交接条件。N03 剩一处调研摘要勘误。结论适用于本轮固定指纹的实施前文档。

## 第四轮独立复核

复核范围为第三轮遗留的 B04、B07、N03 及直接受影响的契约。`HC_TERMINAL_ID=t2cq` 与清单的 `t2cq / task02.md / active` 一致，`HEAD` 为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`。三个成员与批次计划共 57 件，按仓根相对路径排序，拼接每件的 UTF-8 路径、NUL 和文件 SHA-256 原始字节，复算得到 `4d83d4ad2ecf28cdadd1866e5cfec230581b0e4f4227f382550e74b2338a47a8`，与派发一致。 [本轮派发](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/t2cq/task02.md) · [清单](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv) · [第三轮回执](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/t2cq/report01.md)

### 规格轴

**B04 · 已闭环。** #24 D05、设计第 152–164 行、规格第 54 行和 02/03/09 将领域 `inspect(operationRef)` 与 Dispatcher 父命令的持久回执分开判断。领域明确未受理、动作承诺原键幂等、账本健康且身份/输入/修订匹配后，只有原键未 claim 或匹配的 `paused` 可以沿原键进入。基线 `operation-receipts.ts:76–99` 按 owner、能力和意图键查找，首次 claim 才分配父操作 ID，`resume` 保留原 ID。`dispatcher.ts:245–256,345–363,397–407` 对同键载荷冲突拒绝，合并活跃调用，对遗留 `accepted` 返回待核实，对 `unknown`、`invalid-output` 和已结束的其他回执沿用存储结果，子步骤仍用原父 ID 和步骤键。新设计明确保留不确知的原引用，完成或失败的命令结果可以复用。可关联的领域受理只关联原发生，矛盾证据保留待核实。02 单独验证父回执准入。03 与 09 均分别规定父回执已记 `accepted`、领域尚未受理时新增 handler 与效果为零，以及领域已受理、发生尚未确认时关联原回执且效果总数为一。 [#24 D05](../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d05-时间dst错过窗口与崩溃恢复) · [恢复设计](../feature_2026-12-05-issue-24-automations-refactor/design.md#外部写命令的恢复) · [规格](../feature_2026-12-05-issue-24-automations-refactor/spec.md#时钟与恢复) · [基线 Dispatcher](../../../../../../../packages/kernel/src/dispatcher.ts) · [基线回执](../../../../../../../packages/kernel/src/operation-receipts.ts) · [02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [03](../feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md) · [09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md)

读阶段的实施与验收口径也已明确。`dispatcher.ts:300–318,332–353` 可在 Engine 委托边界拒绝读命令的写目标、未声明依赖与已撤销授权。`host-script.ts:1–17,36–71` 仍使用本机用户权限执行扩展并提供 `dataDir`，因此设计和规格把进程直接 I/O 的无副作用要求落实为受信扩展作者契约。02 和 09 要求实际安装测试包、尝试写子步骤并确认被拒，比较领域记录、文件哨兵与投递计数。09 保留普通调用不得借用调度授权、运行中撤权不得报告确认成功的断言。 [#24 外部命令设计](../feature_2026-12-05-issue-24-automations-refactor/design.md#外部扩展命令如何进入调度) · [#24 动作规格](../feature_2026-12-05-issue-24-automations-refactor/spec.md#动作注册与来源可用性) · [基线进程宿主](../../../../../../../packages/kernel/src/plugins/host-script.ts) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md)

### 项目规范和跨 Change 契约轴

**B07 · 已闭环。** #24 02 首次交付 `tests/fixtures/automation-action/extension/{huhu-plugin.json,main.mjs}`，以及位于包外、可按 `operationRef` 核对的 `receipts.ts`。交接包含提交 SHA、清单版本及包内容指纹。03 消费该版并交出两处断点观察，09 接手同一包、受控回执和集成扩展。批次图现有 `#24 08 → #24 09 → #21 10`，并保留 `#25 07 → #24 09`。两份成员计划、09 与 #21 10 约定以实际合入产物解锁正式取证。#21 10 冻结包含 #24 工作台、注册/恢复/规模与回归、#21 06/08/09 的统一候选 SHA。#24 09 可移交已完成的成员结果，同一 Web Key 重登、换 Key 隔离以及公开 MCP 注销和私有通道存活的组合实测由 Lead 在该冻结 SHA 补齐，避免形成反向依赖。26 节点、47 条边及无环结果采用 Lead 在派发中提供的核对记录，本轮复查了受影响的边与验收门禁。 [批次图](program.md#顺序与跨-change-写入归属) · [#24 计划](../feature_2026-12-05-issue-24-automations-refactor/plan.md) · [#24 02](../feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) · [#24 03](../feature_2026-12-05-issue-24-automations-refactor/tasks/03-clock-journal-recovery.md) · [#24 09](../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md) · [#21 计划](../feature_2026-12-05-issue-21-web-h5-unified-host/plan.md) · [#21 10](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/10-integration-cleanup-and-acceptance.md)

**N03 · 已闭环。** #21 调研第 17、192、198 行的摘要与 §4 现统一使用 `apps/web/src/components/chat/ThreadAutomationsPanel.tsx`，与 #24 原始快照第 183 行 T3 Code 固定链接一致。Huhu 基线没有该路径，本地 T3 Code 检出有同路径，指定的 `6a00740f` 对象未在本轮核验。DeepSeek Harness 的插件管理器和 Web 启动测试在本地固定树 `841f76d3` 可读。`external.ts` 的 #25 04→#24 02 交接也与批次表一致。 [#21 调研](../feature_2026-12-05-issue-21-web-h5-unified-host/research.md) · [#21 D10](../feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d10) · [#24 原始快照](../feature_2026-12-05-issue-24-automations-refactor/source/issue-24.md) · [#25 原始快照](../feature_2026-12-05-issue-25-plugin-default-enabled/source/issue-25.md)

### 未运行项

本轮仅作实施前文档和基线源码核对。未运行产品单测、E2E、安装、构建、打包、服务或视觉验证。批量链接、结构、依赖与数据模式检查由 Lead 串行执行。第三轮其余项目维持原结论。

## 结论

**实施前文档复核通过。** B04、B07、N03 的解除条件均已落实到本轮固定指纹的候选。受影响的契约中未发现新的阻塞。实施授权、适用的用户确认及产品实测按批次计划推进。

## 本轮增补审查与原型验收

本轮在同一源码基线上加入 #27 的资料与六张票，并交付四项界面候选。前三个成员的历史审查范围与第四轮固定指纹保留在上文。本轮独立审查的工作范围与实际候选见[派发单](../../../../../tools/herdr-core/2026-12-05-issue-27-batch-prototypes/t2cv/task01.md)。

| 核验 | 证据 |
| --- | --- |
| 来源与票据 | 四份规范的源正文与 GitHub 导出逐字比对；各成员的 plan 与任务文件逐一对应。32 个节点、43 条成员内依赖、16 条跨成员依赖，图无环，六张起始票、一个最终验收点。各票的直接依赖与批次图相符。[批次计划](program.md) |
| #27 回归 | Chromium 实走分类 A 的列表与计数、同名消歧、跨类图、九色、移分类、创建、直接编辑、离开、保存失败和冲突。存储切换纳入同域新文件、删除及复制时的色号游标、缺失分类时只提交变更字段。[规格](../feature_2026-12-05-issue-27-task-tree-and-detail/spec.md) · [原型走查](../feature_2026-12-05-issue-27-task-tree-and-detail/prototype-review.md) |
| #21、#24、#25 | 修正并复验 #21 的一次性 Key 界面清理、#24 的可选 DOM 及提醒深链。#25 已验证依赖与信任确认、安装、恢复默认和只读。四项入口经 360、819、820、1440px 宽度检查，无页面横向溢出。成员记录给出各自的设备视口、主题、场景和模拟范围。[原型导航](prototypes.html) |
| 版本与用户确认 | 批次冻结包解压后四个目录 SHA-256 均与确认记录一致，导航可离线打开。14 个自动化片段在真实 Chromium 中逐一打开及刷新。T2 的 16:30 提醒属于内部核验，四项用户确认均待取得。[离线包及恢复](program.md#原型版本与恢复) |

本轮运行针对 HTML 原型与文档。产品单测、桌面 Electron、真实手机、Host、调度、写入并发与发布套件留给授权后的对应实施票。

### 独立审查后的修订

独立审查先核对了分类新文件、删除游标与字段差量，并发现五处需要对齐的行为或交接。初稿的 56 条依赖在此轮补入三条具体产物交接。当前为 32 张票、59 条直接依赖。[首轮独立报告](../../../../../tools/herdr-core/2026-12-05-issue-27-batch-prototypes/t2cv/report01.md)

| 修订 | 当前可核对的结果 |
| --- | --- |
| T2 来源改期 | 两个原型都从 Tasks 来源区提供「快捷改期」。#27 中正文有未保存修改时，改期只保存同一计划。进入中心才出现离开选择。桌面及窄屏实走确认计划从 r1 到 r2、任务版本仍为 1、正文只存在于草稿。 [#27 走查](../feature_2026-12-05-issue-27-task-tree-and-detail/prototype-review.md) · [#24 走查](../feature_2026-12-05-issue-24-automations-refactor/prototype-review.md) |
| 会话失效 | #21 03 提供写入封锁、冻结和回执查询，#27 05 提供当前任务的差量、版本及在途操作 ID，#21 09 在壳卸载前连接两端。主动导航与失效分别有可验证的结果。 [#21 09](../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/09-deep-links-and-h5.md) · [#27 05](../feature_2026-12-05-issue-27-task-tree-and-detail/tasks/05-inline-detail.md) |
| 任务日期 | #27 的详细新建和直接编辑均允许截止日早于开始日。两个视口的四次提交均通过，创建和更新分别重读了存储值。 [T11](../feature_2026-12-05-issue-27-task-tree-and-detail/spec.md) |
| 只读互动 | 保留评论及提醒读取。05 要对只读 Vault 和只读任务分别断言评论、评论并关闭、状态和提醒的写请求为零。原型走查覆盖提醒和时间线，真实能力调用留给产品验证。 [#27 05](../feature_2026-12-05-issue-27-task-tree-and-detail/tasks/05-inline-detail.md) |
| 同文件写入 | #27 02 先交付分类契约。#27 03 从其提交接手分类编辑器与导航，#24 04 从同一提交接手 Tasks 注册文件。#21 09 明确消费 03 的冻结接口。新边已落到两端票据、成员计划及批次图。 [写入顺序](program.md#跨-change-共享契约与文件唯一写者) |

第二次独立复核逐项解除以上五处发现。对应 #27 原型指纹 `811a1dc4561e`、整批冻结包 `f250c3e65322`。四项原型均待用户对各自场景确认，产品实施留待授权。[复核回执](../../../../../tools/herdr-core/2026-12-05-issue-27-batch-prototypes/t2cv/report02.md)
