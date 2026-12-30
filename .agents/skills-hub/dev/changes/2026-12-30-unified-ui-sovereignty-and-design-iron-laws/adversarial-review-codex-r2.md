# 前端 UI 统一主权与设计铁律 · R2 独立对抗性复审

**NO-GO。** 15 张票的显式依赖图无环，按票据写权和验收顺序执行仍会遇到阻塞。最早的冲突在 01 的真实域出口、03 的包链接与 05 的全仓无环验收。最容易在删旧后遗漏的是跨包测试、断线期间的草稿保护、SSH 启动投影及编辑器构建样式。建议修订下列问题后再开工。

| 复核项目 | Closed | Partial | Open | 合计 |
| --- | ---: | ---: | ---: | ---: |
| R1 Blocker | 1 | 9 | 0 | 10 |
| R1 Major | 6 | 6 | 0 | 12 |
| R1 Minor | 1 | 2 | 0 | 3 |
| R1 Suggestion | 2 | 0 | 0 | 2 |
| 合计 | **10** | **17** | **0** | **27** |

**本轮按修订动作合并为 6 项 Blocker、6 项 Major、3 项 Minor。** 下文 RB、RM、RN 是 R2 的问题编号，包含原问题残余及修订引入的新反例。同一缺口只计一次。R1 的状态统计不能与这 15 项相加。任一 RB 或 RM 未解决均阻止 GO。

## 基准与证据索引

- 审查日期为 2026-12-30。Windows、Node v24.21.0、Oxlint 1.93.0，工作区 `D:\Document\code\huhu`，分支 `integrate/workbench-completion-20261226`，HEAD `baee356006626117fbca933002e81aacd39973e3`。审查对象是该工作区的 8 份根文档与 15 张票，另读 [R1 原件](adversarial-review-codex-r1.md)。原有工作区删除项与未跟踪稿件不作本轮修改。
- T 指 `temp/sources/t3code` 的 [固定提交 a0f0224f](https://github.com/pingdotgg/t3code/tree/a0f0224f053bc1bab4e0479a58e897f01dbd134f)，依据本地检出核查。O 指 `node_modules/oxlint`。U、W、WA、E 分别指 `packages/{ui,workbench,workbench-app,editor}/src`。未加前缀的仓库路径均从项目根起算。下表及正文的数字为本次工作区文件的 1 起始行号。
- 根文档按 README、简报、决策、架构、铁律、治理蓝图、规格、计划的顺序编号。[R](README.md) · [F](brief.md) · [D](decisions.md) · [A](architecture.md) · [I](design-and-product-iron-laws.md) · [L](lint-and-governance-blueprint.md) · [S](spec.md) · [P](plan.md)
- 票据索引　[01](tasks/01-client-runtime-foundation.md) · [02](tasks/02-lint-and-static-gates-engine.md) · [03](tasks/03-ui-primitives-sovereignty-and-slots.md) · [04](tasks/04-layered-layout-bindings-and-multiwindow.md) · [05](tasks/05-editor-decycle-and-shared-pierre-surfaces.md) · [06](tasks/06-shell-chrome-and-system-surfaces.md) · [07](tasks/07-reclaim-notes-and-editor-surfaces.md) · [08](tasks/08-reclaim-tasks-and-automations.md)  
  [09](tasks/09-reclaim-homecli-and-ssh.md) · [10](tasks/10-reclaim-ledger-mail-and-safe.md) · [11](tasks/11-reclaim-versioning-mcp-and-tools.md) · [12](tasks/12-host-entries-delete-legacy-and-build-wiring.md) · [13](tasks/13-multi-surface-parity-and-effect-audit-zero-debt.md) · [14](tasks/14-docs-skills-and-agents-md-overhaul.md) · [15](tasks/15-integrated-verification-visual-and-e2e-acceptance.md)
- 方法包括 Git 清单与路径反查、TypeScript AST 相对导入归一、LF 字节与声明计数、Orca 文件集和 SHA-256 比对、配置加载源码及本地 Schema 复核。按派发仅做静态审查。未运行安装、Lint、类型检查、构建、测试、浏览器或视觉取证。下列反例给出可复查的输入与预期，未把计划内测试写成实测通过。
- Closed 指 R1 所需的设计归属、行为与验证已明确。Partial 指已有有效修改，仍有反例、写者缺失或矛盾。Open 指原问题未获实质响应。分级按当前影响评估，未因尚未实施扣分。

## 一、R1 的 27 项关闭核验

| R1 项及原件行 | 状态 | 修订证据、源码复核与裁定 |
| --- | --- | --- |
| B01 · 23–28 | Closed | A:139–154,197–200、03:25–31,47、04:23–26,39–43 将读口放 foundation，layout 提供值，导航逻辑归 01:37。U/components/{PageLayout.tsx:1–2,MasterDetailPane.tsx:151–152,AdjustableSeparator.tsx:1–6} 的调用方向有了合法归属。原语反引及跨档重挂均有反证。 |
| B02 · 29–34 | Partial | 01:27–31,46、04:27–31 覆盖 W/engine-client/client.ts:117–141,290、W/state/ui-store.ts:1–6,52–61,134 的传输、取消和 DOM 回焦。但 A:75–80 的纯 Node 保证仍穿过直接导出 TS 源码的 contracts。见 RB02。 |
| B03 · 35–43 | Partial | D:42–44、01:7–12,21,32 补齐 85 条边与 5 个出口。`plugins/tools/src/shared.ts:34–37`、`plugins/notes/src/shared/wiki.ts:10` 仍超出目录或传递检查的明示范围。共享定义和唯一写权不齐，见 RB01、RB02、RM02。 |
| B04 · 44–49 | Partial | 05:10–14,20–23、12:36 已处理 E 下 5 处反引以及 `packages/editor/build/editor-catalog-keyspace.mjs:35`、`check-host-endpoints.mjs:29,36`。05:31 仍会遇到其他包环，A:201–203 对注入方向有缺口。见 RB01、RB06、RM03。 |
| B05 · 50–65 | Partial | 04:32–35、06:29–34、08:22–23、10:9,21、12:26 覆盖五桥三槽，并保留 `plugins/mail/src/shared/desktop-attachments.ts:46–48` 的值。WA/workbench.tsx:105–118 的断线保活与 08 的可写连接寿命不同。见 RB05。 |
| B06 · 66–76 | Partial | A:253–255、09:24–29、12:34 已覆盖 `scripts/renderer-projection.mjs:36–48,128–136` 的精确集合局限及文件窗回退。12:26 将桌面启动桥列入双端共用登记，未给出隔离后的注入边。见 RB05。 |
| B07 · 77–89 | Partial | P:30–35,89–103 和 05:24–27 已前置 Pierre 与主题。`plugins/notes/package.json:22–26`、`packages/editor/package.json:71` 同 03 的新依赖产生阶段环，01:42 仍允许空入口，域测试未获写权。见 RB01、RB04。 |
| B08 · 90–99 | Partial | D:52–56、03:30,39–42、12:28,33、15:33 已覆盖五层 A 类反例、锚点和失败重试。`packages/editor/build/ok-scope-plugin.mjs:78–90` 与 U/fonts/noto-fallback.css:1 仍会引入表外层。见 RB06、RM04。 |
| B09 · 100–110 | Partial | 12:17–19,35–43 已点名旧检查、回放与显式测试。`apps/engine/test/plugin-manifests.test.mjs:5–10,184–192` 的后缀错写，U 旧测试与十个插件测试漏接。见 RB04、RM05、RN01。 |
| B10 · 111–120 | Partial | 02:23–31,38–46、03:48、13:13–16,27–29 已找齐 14 与 24 处。`scripts/check-lint-rules.mjs:294–296,320–322,350–358` 的禁用样例与临时配置仍有反例，切换时序冲突。见 RB03、RM01。 |
| M01 · 121–126 | Closed | D:75–76、I:101、10:25–27,36、15:34 明确合成秘密、可见节点、主树和 portal 清除、Web 比对与桌面 30 秒请求。吻合 `plugins/safe/src/ui/PersonalSecretFields.tsx:50–81,119–162`，禁止为消 React 报错延迟遮蔽。 |
| M02 · 127–142 | Closed | F:23–55、P:91–99、S:112 区分文本、JSX 与实际固有元素，59 个路径和 LF 全对。`scripts/check-source-size.mjs:21–37,139–146` 的跟踪和路径基线单独保留。F:17 对测试排除的措辞另见 RN01。 |
| M03 · 143–150 | Partial | F:34–37、03:48、07:26、08:28、10:31 纠正目录分母和三例，S:116 仍按三个混合测试交付。`plugins/notes/test/attach.test.ts:4–14,65–86` 等有独立后端断言。见 RB04。 |
| M04 · 151–191 | Partial | L:73–105,116–123、02:32–34 已拆 AST 与图检查。`oxlint.json:21–31,60–82,117–147` 的后端深路径禁令、工具单文件、编辑器与禁用规则自身仍无完整接替。见 RM01–RM03。 |
| M05 · 192–210 | Partial | L:127–137 明确了十类检查和实机分工。`scripts/check-ok-class-collisions.mjs:207–240,344–345` 的传递导入反例、E/editor.css:1–2 及构建转换仍有缺口。见 RB06、RM04。 |
| M06 · 211–224 | Closed | F:64–72、01:40–41、03:26–29,37–38,49、04:41–43 分清上游与本地选择。复核 T/apps/web/src/lib/observeResize.ts:19–108、hooks/useStableCallback.ts:3–18、components/ui/shared-tooltip.tsx:128–195,569–625、components/chat/ComposerBanner.tsx:318 起及 T/packages/shared/src/textDirection.ts:48–111。保留异常隔离、重放、逃逸回调、触控与文本方向反证。 |
| M07 · 225–234 | Closed | D:100–102、I:13–28、S:75–79、13:21–30、15:30–31 已分插件命令、真实直调、四维授权与本地／PR 两种模式。可对应 W/shortcuts.ts:2–15、W/home/Dashboard.tsx:458,511–516 及 `plugins/tools/src/engine/descriptors.ts:55`。新流水线的实际调用仍须落实，见 RM06。 |
| M08 · 235–250 | Closed | I:96–151、S:84–86、06:22–27、07:22、08:27、10:29 对齐 `plugins/tasks/src/ui/HomeWidget.tsx:67,91–99` 的 5 秒窗口、`plugins/notes/src/ui/comments/commentAdapter.ts:35` 的直接删除、`plugins/mail/src/ui/MailModuleController.tsx:262–338` 的双排空与 U/styles/tokens.css:3–39。 |
| M09 · 251–262 | Partial | P:16–22、12:30–31、15:40–42 补上冻结预算、错误页与主进程间接 React 负测。`scripts/renderer-first-paint.ts:13–22` 仍需同步的 DOM 写者，主题纯函数与首绘之间缺一段接口。见 RM04。 |
| M10 · 263–272 | Partial | 15:29–42 正确区分 IME、packaged、基线名与双 SHA。`tests/visual/widths.spec.ts:19,28,60–77` 的现有基线不具备候选新增维度，另有旧 E2E 路径未分配。见 RM05。 |
| M11 · 273–280 | Partial | L:159–189、14:13–29,35 分开了仓库与随包技能、索引与同步，但 `scripts/ui-author-fixtures.test.mjs:153–162` 的替代测试与生产配置在 12–14 之间尚无确定的生效顺序。见 RM06。 |
| M12 · 281–297 | Closed | F:76–89、P:18、11:9,25–26、12:24–25、14:29 安排两次核树与双向交接。对照同级 Change `2026-12-28-accounting-firm-books/design.md:10`、C1 的 `design.md:79`、C3 的 `spec.md:33` 及 Tools 描述符第 55 行，已区分已交付、暂缓与未来共享。 |
| N01 · 298–303 | Partial | L:22–44,83–105 的 23 个 ID 与 02:25–27 一致。A:116–188,194–205 的目录分母、R:92 与 03:48 的责任人和 F:68 决策号仍有偏差。见 RN01、RN02。 |
| N02 · 304–309 | Partial | F:35–38、P:28 已纠正 50 槽、51 style-parts 与 19+2 包。WA/{feature-skin.ts:1–30,access-skin.tsx:1–12,workspace-skin.ts:2–12} 与 U/styles/index.css:4–83 相符。L:152 的生产脚本数和 S:116 的测试数仍混用，见 RN01。 |
| N03 · 310–315 | Closed | P:111–129 的 19 行覆盖 S:33–98 全部十节和 S:102–119 全部 18 项，无空行。P:11、15:12,45,50 明确同名证据和汇总顺序。执行口径见第五节。 |
| S01 · 318–321 | Closed | 06:32–34,39 与 13:30 共用同一演算表，按 WA/WorkbenchSessionBindings.tsx:98–126、WA/use-mail-unread.ts:4–23 覆盖旧响应、未知未读和禁止越权。设计已要求填写，运行记录留实施期。 |
| S02 · 322–324 | Closed | P:133–142、15:10–12,43–45 区分历史快照与现场准入、验收与回收，符合 `AGENTS.md:27–38,45`。本次未开新检出或工作会话。 |

## 二、必须先改的六项阻塞

### RB01 · 03 把反向包边锁进了 05 的验收版本

**反例。** P:30–34、D:125–128、03:43 要求 04–11 之前配齐真实直接依赖和链接，05:31 要求包级图 100% 无环。按 A:49–52,203，UI 消费插件 shared/manifest，且 05:22 要注入 editor。此时 `plugins/notes/package.json:22–26` 和 `plugins/tasks/package.json:24–29` 仍依赖 UI，另九包也一样。于是 `ui → plugin-notes → ui` 在 05 删除 `editor → ui` 后仍成立，直至 12:13,38 才解除。若延后声明 UI 对插件的依赖，07–11 的包解析又没有下游可用的链接。03 刚加 editor 时还会与 `packages/editor/package.json:71` 互指。05:10 只允许写 editor 清单，不能在该票更新锁文件。`pnpm-lock.yaml:561,641,1091,1436–1488` 可见这些依赖按 importer 记录。

另一条前置缺口来自 01:9,42,46。11 个域要到 05/07–11 才有实现。空 TS 入口能通过一次 import，却不能让 05 的模型被真正解析，也会掩盖导出遗漏。P:89 还分配了 01:12 没有的 `builtin-plugin-meta.ts`，而其 `cssPrefix` 位于 `packages/contracts/src/builtin-plugin-meta.ts:7,23,28`，明确应由 12:11 切换。

**修订。** 把阶段图与最终图的输入写进 P、D17、02、03、05、12。01 只公布已有基础出口，锁住 02 新包的安装时点。03 只声明本票真实消费的包。05 由 Lead 同步移除 editor 反向边、加入 UI 正向边、刷新锁与链接。05 提交可独立消费的两个模型子路径，域入口在实现完成后由 Lead 串行登记并实际调用。业务票用隔离的目标清单和真实源码验证当前闭包，含插件旧 UI 边的工作区不签无环。12 在去掉旧插件依赖的同一批变更接入真实清单并强验全图、全出口及冻结安装可复现。删掉空入口选项。不留转发层、兼容别名、第二套运行配置或单独交付的中间版本。若坚持 05 即全图通过，则须把旧插件 UI 依赖的实际摘除及所有消费切换整体提前，不能单靠提前改锁文件。

### RB02 · 无 DOM 编译与原生 Node 装载缺可行的依赖闭包

01:14,28–32,46 和 A:75–96 要求 ES 库、`types: []`、全子路径在纯 Node 下 `import()`。真实迁入项给出两组独立反例。

1. W/engine-client/query.ts:5–13 从 `@huhu/contracts` 取运行时值。`packages/contracts/package.json:7–13` 指向 TS 源，`src/index.ts:1,28,39` 带入 `capability.ts:27` 的 AbortSignal、`mcp-routing.ts:16` 和 `public-host.ts:106–107` 的 URL / URLSearchParams。05 的 U/components/commit-graph-model.ts:1 又经 `git-history/read.ts:2,117` 到达 crypto 和 TextEncoder。`types: []` 只限制自动包含的类型包，不能阻止实际依赖引入环境声明。`tsconfig.base.json:11,15` 的 skipLibCheck 不会跳过这些自有 .ts 源。靠测试所带的 Node 类型碰巧通过，无法证明生产源隔离。
2. U/components/review-diff-model.ts:1 的 `@huhu/contracts/line-diff-review` 解析到 `src/line-diff-review.ts:1`，再请求 `./line-diff.js`。磁盘只有 `line-diff.ts`。同样，contracts 根的 `./capability.js`、git-history 的 `./pager.js` 都只有同名 TS。原生 Node 去类型不会替换后缀。`plugins/tasks/src/shared/index.ts:1–9` 亦用 .js。载入 manifest 的 JSON 还要匹配真正的模块加载方式。即使 01 的空入口通过，05 和域接入后仍会失败。

**修订。** 在 01:12 开放必要的 contracts 纯源码、导出、Notes 共享解析实现和消费端写权，逐符号选择环境无关的 DTO 与算法入口，避免从总入口意外携带其他服务实现。W 的查询刷新与取消留端口，平台实现归 04。给生产源和 Node 测试明确不同的编译根，直接根覆盖检查同步更新，另验生产闭包中 DOM/Node 全局负例。`pnpm-lock.yaml:12630–12638` 同时存在两套 query-core，须锁定与实际 react-query 一致的实例。明确 01/05/12 的装载命令和产物。若承诺原生 Node，则提供真实可解析的 ESM 闭包并校验值导出及 JSON。若本意是通过仓库现用 TS 加载器在无浏览器的 Node 运行，须写明加载器及范围，另验编译产物，禁止将 Vitest 解析成功当作原生直载证据。不引入旧路径转发。

### RB03 · 旧门禁在 12 被删，直到 13 才替换调用方

02:9,12–13,39,44–46 同时要求旧树照常运行、升级生产 `scripts/check-lint-rules.mjs`、保留旧路径或增加 `--candidate`。这与 F:12、D:3,125 的零过渡开关约定冲突。12:18 删除六个插件及五个检查，13:6,12,27–29 才能修改根 lint、删除旧配置和迁抑制。`package.json:8` 仍执行 `oxlint -c oxlint.json .` 及旧检查，`oxlint.json:2–7` 指向已删文件，`scripts/check-lint-rules.mjs:17–19,350–358,403–424` 仍读 JSON。若 02 已直接改成新配置，原生产样例反而提前脱离生产门禁。13:12 没有该脚本写权。即使中间状态不发布，12:42 的零残留及 02:46 的真实验证也无法同时成立。

**修订。** 02 将候选生成器与测试驱动放在新包内，用独立夹具覆盖旧行为，保留未改动的生产入口。把图、CSS、文档和对账脚本的可用版本都排在调用它们之前。将根配置、根 lint、检查驱动、所有旧脚本及依赖它们的测试、旧配置删除和 14 个真实抑制 ID 迁移合并给一个切换写者。可由 12 完成产品接线，13 一次替换整套门禁，12 的删除与验收清单同步后移。03 迁 24 条负测，切换票复核并移除旧文件。落地无双入口、无旧名字、无参数分流。用故意破坏一条 override 的生产夹具验证根命令与沙箱同时失败。候选图、CSS 在 03–11 只验已经存在的目标子图和固定反例，12 后强制对完整工作区与两份 HTML 执行，不让未迁插件提前触发全仓零 CSS，也不把旧目录永久排除。

### RB04 · 删旧会破坏未入账的测试，部分目标测试没有写者

**新增反例。** 沿用 R1:145 的文本口径，插件 `*.test.*` 含 `src/ui/`、`@huhu/workbench` 或 `@huhu/ui` 为 143，增加 Orca 五件得 148。再按相对路径反查 `packages/workbench/src/engine-client/client.js`，得到以下与 148 不重叠的 10 件。保留原 148 统计，另建覆盖旧包直接消费者的集合，当前两集合并集至少 158 件。不能把 158 当作纯 UI 用例数。

| 位置，相对 `plugins/<id>/test/` | 迁移要求 |
| --- | --- |
| safe · `personal.engine.test.ts:12` | 保留引擎读写与身份断言，改接新 EngineClient 和传输端口 |
| ssh · `candidate-perf.engine.test.ts:16`、`file-bookmarks.engine.test.ts:9`、`file-properties.engine.test.ts:8`、`forwarding.engine.test.ts:13`、`host-auth.engine.test.ts:16`、`monitor.engine.test.ts:12`、`preferences.engine.test.ts:9`、`scp-download.test.ts:9` | 保持真实引擎、错误类型和传输行为。不能把全部后端断言平移到 UI |
| versioning · `remote-auth.engine.test.ts:14` | 保持真实 boot 与授权失败路径，替换 CapabilityError、EngineClient 来源 |

S:116 的“三个混合引擎测试”只够作样例。除 07:26、08:28、10:31 已列的三件外，以下均可直接定位。`mail/test/pane-save.test.tsx:25–28` 对两个引擎符号是类型导入，须与真正运行后端的断言区分。

| 相对 `plugins/` 的混合文件 | 必保行为与归属 |
| --- | --- |
| `notes/test/attach.test.ts:4–14,34,65–86`、`document-events.engine.test.ts:7–8`、`document-session.test.ts:1–13` | 附件预检和编码归纯域，真实落盘、操作记录及会话联动保留引擎或跨包集成测试 |
| `mail/test/sync-engine.test.ts:5–13,449–458`、`homecli/test/workbench-tools.test.ts:1–10`、`ssh/test/shortcuts.test.ts:6–26,182–193` | 保留真实同步、启动、派发与权限测试，拆通知路由、终端路径和广播选择 |
| `mcp/test/mcp-sources-panel.test.ts:6–9,441`、`tasks/test/task-drafts-engine.test.ts:7–16,28`、`tasks/test/task-graph-scene.test.ts:7–12,38,303–304` | 保留诊断截断、草稿重启与拒写、真实目录快照和懒加载所有权，给跨包场景独立归属 |

05:10,33 与 07–11 各第 8 行、验收段要求提交纯域测试，但未准写 `packages/client-runtime/test/domains/<id>/`。03:13、04:11、05:10、06–11:8 与 12:17–19 也无人完整接管 `packages/ui/test/` 旧根文件。`access-style-topology.test.ts:8,22–34`、`style-sheet-architecture.test.ts:8,21–32`、`workbench-renderer-style-owners.test.ts:25,33` 删除后会读不存在的路径。03:48 新增嵌套类型负测，旧 `author-button.type-tests.tsx:1–3` 仍导入已删入口。

**修订。** P:89–103 补四类列项。01 提供测试传输工厂，05/07–11 各获纯域测试与本插件混合测试写权，05 与 11 的模型测试逐文件分开。03–11 逐项分解 UI 的 46 个测试、1 个类型负测、4 个辅助文件和 W/WA 的 44+18 件。12 持有整合对账及旧文件删除，登记旧用例、断言、环境、新文件、运行入口和删除理由。引擎与客户端共同测试放入明确的集成测试项目，避免为测试给后端生产包反向添加 UI。12 扫描动态 import、vi.mock、相对 .js 和读源码字符串，删去一个必要映射必须失败。15 同时核对实际发现清单与执行结果。

### RB05 · 共用注册表的 SSH 边与断线草稿的寿命仍不明确

**桌面边。** 09:27–29 将 SshStartup 与四个独立窗放在 `features/ssh/desktop-windows/`。A:202,204–205,253–255 仅允许桌面 app 导入该目录，12:26 又要求共用 `shell/builtin-registry.ts` 登记全部五桥。若登记写成带运行条件的动态导入，Web 仍有可达边。若干脆不登记，桌面恢复可能丢失。WA/desktop-workbench.tsx:10–27,34–42 将 generation、capture 和恢复入口留在桌面。WA/workbench.tsx:82–83,128–155 则先于 desktopViews 检查解析文件 hash，`plugins/ssh/src/ui/FileWorkspace.tsx:173–176` 使用具体 fileSessionId。只测新窗是否能打开不足以保护原 Web 链接。

**断线边。** 08:22 只列可写时的 TaskQuickDraftConnection。WA/workbench.tsx:105–118 在 engine provider 之外按库绑定 `bindTaskQuickDraftVault`，WA/WorkbenchSessionBindings.tsx:119–126 另行控制可写连接。`plugins/tasks/src/ui/task-drafts.ts:38–56,159–193` 明示绑定必须跨断线存活。若把两者都放入随连接卸载的桥，activeVault 被清空，尚有 pending 记录时第 54 行的比较可能允许离库。若仅保留连接而漏绑定，第 166 行又会直接返回。

**修订。** 04 明定会话作用域、断线期间持有的库作用域与可写代次三个生命周期。06 持有库级草稿作用域，08 交付绑定、连接和排空契约，12 枚举关联。四个通用桥加一个桌面注入槽，桌面 app 独有懒导入，公共表仅接受注入句柄，不引用桌面实现。图检查从 Web 根沿所有边验证，包括在条件分支内的 import。记录以下正反序列。

- A 库待写 → 断线 → provider 卸载 → 切 B，仍须阻断或按现有协议结算。重连后只认匹配库、主体、代次与原键，核对旧响应与重复订阅。叠加 WA/use-mail-unread.ts:4–23 的未授权、未知未读及 `plugins/mail/src/ui/mail-notification-command.ts:9–31` 的延迟打开失败，旧消息不能在新库重放。
- Web 正确文件 hash 打开对应共享文件会话，错误库、失效会话拒绝，不调用原生开窗。桌面仅启用时每客户端恢复一次，切库和停用中止迟到回调。保留 U/components/TerminalView.tsx:353–637 的隐藏连接、拿到 control 后才输入、失败交还、掉线不重领，验证旧窗与新窗始终单写者。

### RB06 · 九层源声明一致，构建会产生未登记层并有碰撞漏报

**已通过的文本核验。** D:52、A:133,228、I:51、S:58、12:28 六处顺序完全相同。

```css
@layer theme, tokens, base, vendor, primitives, layout, surfaces, shell, features;
```

两份现存 HTML 的旧序与锚点在 `apps/desktop/src/renderer/desktop.html:3–15`、`apps/web/web.html:3–19`。03:42 负责新增 layers.css，12:28,33 改 HTML 和碰撞脚本，13:25 做字节对账。对账建议截取首个有效声明本身比较，保持 charset 与 CSP 在前，声明早于任何可能建层的样式。还需核对产出 HTML 与加载图，不能只读源码模板。现有 `scripts/workbench-vite-options.ts:15,34,52` 同时接预加载与 OK 变换，删锚点与摘插件同批生效。

**反例一，生成层。** `packages/editor/build/ok-scope-plugin.mjs:78–90` 会把上游 properties 变成 `properties.huhu-ok`，其顶层名称是 properties。`scripts/check-ok-class-collisions.mjs:144–150,189–203` 还依靠该名识别 OK 来源，`scripts/check-ok-class-collisions.test.mjs:53,73,81,147` 有对应样本。保留原名会在九层以外建层。只改生成端又会漏掉 C。05:10 和 12:12 都未授权该构建插件。E/rich/OkRoot.tsx:7–8 实际引入 E/editor.css，后者第 1、2、57、258 行含旧序和 modules 块。E/{math/katex,reading/compact-view,rich/codemirror-tokens,rich/token-map}.css 各第 1 行以及 U/fonts/noto-fallback.css:1 也有旧序。A:232,243 的 vendor 文件归属还漏了 rich/reading。05 只准去环，03 未获 fonts 写权，12 只列两个编辑器构建钩子。

**反例二，宿主取类。** 当前 `scripts/check-ok-class-collisions.mjs:206–240` 仅识别带引号的单跳 `@import "a.css" layer(...)`，直接将文件名放入 Set。输入为 `entry.css → layer(surfaces) 下的 a.css → 无 layer 的 b.css`，b.css 定义与 OK 相同的类。只改第 213 行正则时，b.css 的类进入 hostClasses 却不进 hostUiClasses，344–345 行的 A、B 都不报。`url()` 导入、相同文件在两种层上下文复用也需覆盖。仅在 .ts 源生成的类不会进入 207,296–317 行的 TSX/HTML 令牌扫描。C 检查作用域，无法代替这两项。

**修订。** 交 05 或 12 一人完整接管上述自有 CSS、生成插件与测试，不改上游快照。把属性默认值归入有明确定序的 vendor 子层，例如 `vendor.ok-properties`，同步取类、作用域、合规 backdrop 与恶意越界的反例，比较默认值覆盖关系。把 Huhu 编辑器外壳样式迁至 editor-chrome，受控 .ok-root 映射保留在 vendor。02 的 CSS 检查与 12 的碰撞脚本共享导入解析及有效层遍历，按规范绝对路径和有效层上下文去重，支持引号、url、嵌套、子层与循环。B 复用 TS 类索引，保留第三方与状态类的合法反例。五层逐一做直接、子层、单跳和传递同名注入，均须 A 失败。额外注入 OK 独有 token 和越界规则分别触发 B、C。验证构建产物确实含预期来源层，避免丢一层后其余层仍让 `foundOk` 成立（321–345,362）。重排冷启动、编辑器先开、懒样式失败后跨页重试，三者均不得新增顶层或改变样式归属。

## 三、六项 Major 与标准化 Oxlint 专项

### RM01 · 插件结构可行，沙箱、生产配置等价性和删除反证尚未闭合

**可采用的部分。** 逐项比对 L:22–44、L:83–105 和 02:25–27，23 个不重复的规则名、实现名与分组 5+6+12 一一吻合。对照 T/oxlint-plugin-t3code/{package.json:1–13,index.ts:1–16,test/utils.ts:14–20,181–227,247} 与 T/vite.config.ts:394–413,922，上游使用 @oxlint/plugins、Effect、Vite+ 和批量 CLI。Huhu 自建薄类型封装、RuleTester 和独立根 TS 配置是本地选择，结构上可行。

| 本地核验 | 证据与生效条件 |
| --- | --- |
| 导出与 Node | O/package.json:3,34–47、O/dist/js_config.js:35–65 支持根模块、plugins-dev 和 TS 配置。`.node-version:1` 为 24。O/dist/lint.js:15825–15850 对插件取 default，index.ts 须默认导出带 meta.name 与 rules 的对象，规则键仅用短名，不能再拼一次 huhu。 |
| 配置 | O/dist/index.d.ts:587,596–604,655–663,753,767,783,7093–7110 及 O/configuration_schema.json:11212–11239 支持 defineConfig、三类 categories、jsPlugins 的 name/specifier、denyWarnings、reportUnusedDisableDirectives。显式 plugins 覆盖基础集。保持关闭 typeAware，按最终规则差异逐项评估，不能从 Schema 推导运行时覆盖。 |
| 测试 | O/dist/plugins-dev.d.ts:4184,4235–4279 与 plugins-dev.js:110–125,246–258 提供 describe/it 接口和原生解析环境条件。给 TSX 案例真实 filename，注册 Vitest 回调，另设被发现的沙箱测试文件。`test/sandbox-harness.ts` 本身只是工具，02:45 需点名实际调用它的测试与发现清单。 |
| Windows | 继承 `scripts/check-lint-rules.mjs:364–378` 的 process.execPath + 绝对 bin + 参数数组，同 T/oxlint-plugin-t3code/test/utils.ts:220–227。配置与模块路径用原生路径和 file URL 正确互转。比较诊断前先以真实工作目录解析，再相对化、归一斜杠。对跨盘临时目录、空格、中文、路径大小写分别验文件数、规则 ID、位置和级别。 |

**失败输入。** L:56–59 的候选根配置 import 了裸包 oxlint。`scripts/check-lint-rules.mjs:350–358` 的沙箱建在系统临时目录，照 02:39 仅复制插件 src 后若仍把该根配置原样放入沙箱，其模块祖先未必含仓库 node_modules，指定可执行文件绝对路径也不会改变配置自身的 ESM 解析。反过来，只用工厂生成一个能跑的 JSON，也可能漏检真实根配置漏接 override。`--print-config` 无法代替执行 23 个真实反例。

**修订。** 在仓库上下文加载真实 default 与工厂结果，核对标准化后的生效配置。临时树使用由该结果生成的纯配置和保持相对位置的完整运行源码，或明确在可解析依赖的祖先下建沙箱。分别对真实根配置与隔离配置跑等价代表路径，验证 Windows 与 CI。用 `process.execPath` 启动实际 bin、`--threads 1 --format json`、固定 cwd，不能把加载失败当成规则命中。

02:39、D:95 说按组撤，S:97,107 要证明每条有效。要求从相同基线独立撤 23 次，保持相同输入集合并核对多诊断差集。`scripts/check-lint-rules.mjs:294–296,320–322` 存在合法禁用，删除规则后指令可能变成未使用，不能一概要求只减少一项。把纯规则反证、带理由/无理由/失效指令及 denyWarnings 的 CLI 测试分开，声明各自诊断和退出状态。现有脚本 386–397 固定要求退出 1、每例至多一个 code，403–424 还存在分组和累积删除，不能沿用这些假设。L:101 要拦自我禁用，需在禁用指令作用域外增加独立注释审计或等效不可自我屏蔽的验证，覆盖无理由整文件禁用、禁用本规则和块指令。

### RM02 · 插件接入工作区还缺可检查的编译根、规则范围与写者

- **发现不等于编译。** `pnpm-workspace.yaml:1–6` 与 `vitest.workspace.ts:1–3` 的通配已够，根 `tsconfig.json:7–9,23–28` 也已包含 oxlint.config.ts。`package.json:9–11`、`scripts/check-workspace-type-roots.mjs:17–23,39–52,86–111,118–127` 对每个普通包要求完全一致的 `typecheck` 命令 `tsc --noEmit -p tsconfig.json`、严格选项及直接根。`scripts/typecheck-supplemental.mjs:14–17` 不代跑新包。L:15–20、02:23 和 01:14 应写明两包继承根 base，含 src 和 test，启用 noUncheckedIndexedAccess、exactOptionalPropertyTypes、noImplicitOverride。插件另加 `allowImportingTsExtensions: true`，显式 .ts 后缀、import type、无运行时别名。Huhu 的 `tsconfig.base.json:3–15` 未启用该选项，T/tsconfig.base.json:9–11 已启用，单开 erasableSyntaxOnly 不够。
- **Knip 与安装。** `knip.json:13–30,85–86` 的 UI 负测仅匹配 test 一级，03:48 已改到 test/primitives。12 改为嵌套匹配，点明工具包 src/index.ts 由 jsPlugins 字符串加载，配置、测试驱动和声明入口都须被识别。补删一个规则注册、一个测试根后必败的夹具，不忽略整包。02 若声明 devDependencies，要在并行 01 写锁前交清单，Lead 串行更新 importer、链接，按 `.github/workflows/ci.yml:30–35,63–69` 与 `scripts/sync-version.mjs:18–38` 验冻结安装和版本。无需把工具包引入产品运行依赖或发行包。
- **原规则不能减防。** `oxlint.json:21–31,60–82,117–147` 禁全仓私有深路径、跨插件相对 src 和 shared 反引 engine/kernel。L:86,118–121 的“前端禁用”加零 UI 包环仍可让 engine 单向越过兄弟插件公开出口。保留内置约束或交图检查，加入跨插件相对路径、同插件 shared 回引 engine 的负测。L:84–86 的 `src/{engine,shared}/` 不匹配 `plugins/tools/src/shared.ts`。01 应一次切成目录并更新所有消费，或明示纳入文件及其传递边。`plugins/notes/src/ui/documents/WikiDraft.ts:2–4` 还经 `shared/wiki.ts:10` 与 `shared/wiki-generated.ts:1` 进入 vault，须一起切断。01:12 需允许写真实 DTO 和必要解析模块。`plugins/tasks/src/shared/index.ts:3` 也要随 references 转导一起改。
- **范围与修复权。** F:47,50 记录 editor 自有静态样式和 42 个 effect。E/rich/RichMarkdownEditor.tsx:192,213,674,757 有实例。L:74 覆盖编辑器自有代码，L:91,99–100 却不覆盖，I:53,83 与 13:35 又称全仓。05:10,12 只准去环，13:12 无编辑器、普通脚本、app 后端或其他 engine 文件写权。02:31 发现真缺陷时不能把全部问题交给越界的 13。明确自有源码、测试、不可改快照三类边界，给 05 与 Lead 分配实测命中的修复权并逐项复验。原 `oxlint.json:154–164` 的 Orca 路径随迁移更新，例外只针对哈希锁定的原件。
- **规则严度。** L:88–90 还需覆盖相对导入原语及包内转导。`hu-layout-*`、`hu-pane-*` 须按 CSS 生产者区分，不能误禁合法布局。02:14,47 的 400 LF 限制严于 `scripts/check-source-size.mjs:21–32` 对 .ts 的 500，脚本与包外 test 又不在该检查内，须另验 LF。保留所有适用的旧 lint 行为包括页面/卡片、日期输入、调度、通知、Core 与库边界。新增文案规则的细节见 RN03。

### RM03 · 03 和 05 对真实 Pierre 组件的归属冲突，矩阵不能直接生成检查器

03:32–34 指定 FileTreeSurface 属于 primitives，且要求同时消除 row.title。U/components/FileTreeSurface.tsx:1–6 直接引用 `@pierre/trees/react` 并传播 style，实际命令式赋值位于 U/components/FileTree.tsx:1–4,193,275。DirectoryFileTree.tsx:2,70 与 ChangeFileTree.tsx:3,125 都调用 FileTree。按 A:146,164,198,201 和 L:92,120，03 原样接管将违反引擎独占，05:15,26 的清单又没有这段 Shadow DOM 适配。CommitGraphTable.tsx:12–14,117–122,168 还直接调用只准原语使用的 useVirtualizer。ReviewDiff.tsx:1,15 需要 diff 与剪贴板接口。原语只批准 React，A:197 又把 react-dom 的 flushSync/createPortal 限给 foundation，须给相关调用合法出口。

**修订。** 03 交付通用受控提示锚、焦点、虚拟化与图标能力，05 接收 FileTree、实际 Pierre 包装、Shadow DOM 标题清除和树虚拟化测试。替换旧 style 透传，并用 U/components/VirtualRowGroups.tsx:86–115,241–251 的能力核对选中行、滚动、可见范围和测量，差异提前交 03。将 diff 纯计算归 05 的 runtime 模型，或精确登记必要依赖。A:201 的“下方独占表”要列出可导入的具体包和子路径，区分内部层与通用外部库，补 React 运行时、受控 editor 插槽类型和 vendor/orca 的单一消费边。若注入由 Notes 组装，05 只交槽实现，07 负责接线。禁止 editor 反引 UI。06 与 10 可独立于 05 的条件为测试装配不读取未来的真实注册表、任何 Pierre/编辑器外壳均由消费域装配。若 C1 已合入并出现 09 对 08 的 ELK 消费，须在 F:80–85 的核树步骤当场加边或前置共享适配。

### RM04 · 纯主题、首绘写入与字体回退之间缺少明确接口

03:40–42 要求 themes 无 DOM，04:29–30 把 controller 移入 bindings。`scripts/renderer-first-paint.ts:13–22,57–66` 却读取单文件、剥离特定 export 后拼接 `.initialAppearance(document.documentElement, window)`。U/appearance-rules.ts:58–70,84–90 会直接读缓存、媒体偏好并写字体与侧栏宽度。只改路径会失去这个调用，照搬则打破纯度。L:91 的动态几何许可也没有说明字体和用户设置写入。

WA/access-skin.tsx:2,31 在挂载前等待 `installWorkbenchUiFonts()`。U/fonts/workbench-fonts.ts:59–82 先注册 FontFace，失败再加载 CSS，最后退回系统字体。`scripts/workbench-noto-fonts.ts:6,85` 读取 unicode-ranges 和 noto-manifest。`scripts/workbench-theme-css.mjs:134–153` 仍按两个将删除的 style-parts 入口投影色板。U/styles/index.css:6 的 JetBrains Mono 也需明确归属。L:152 遗漏字体脚本。若只保留 A:134 的 core 结构，首次渲染、字体回退和扩展色完整性均缺可复核的接线。

**修订。** 03 导出单一纯求值函数。04 给出最小 DOM 应用适配器，12 把同一计算与首帧必需的读写编入无 React 的阻塞脚本，保留 CSP、缓存不可用、系统偏好和启动前后同值测试。精确登记字体、侧栏宽度的写者、范围和单位。03/04/12 明确字体数据、注册与回退、构建插件和测试路径。首屏验证 Noto 正常、注册失败及两路径失败三种情形，系统字体回退不阻塞使用。保留 `packages/ui/test/workbench-noto-fonts.test.ts:90–136` 与 `tests/e2e/workflows/noto-font-registration.spec.ts:8` 的证据入口。

15 个分支的计数无误。U/styles/components/review.css:189–206 八个暗色选择器加 W/shell/window-title-bar.css:153 为九。Apple 六处为 U/styles/components/{button-base.css:151,panel-card.css:14,titlebar-search.css:45,50}、W/shell/{module-rail.css:51,window-title-bar.css:19}。其中 titlebar-search:45 是否定选择器。必须保留 `@supports`、forced-colors、减少透明度、焦点、展开状态和非 Apple 回退，生成变量仅表达主题差异。L:128–137 的十项已逐条分配解析责任，仍需把“样式族”定义为固定的实际加载集合，防止仅以不同文件名拆开同一有效上下文。冷／热启动、同一共享请求并发失败、取消后迟到、切页后重试应对照 U/view-styles.ts:24–43,72–101 与 E/rich/codemirror-view.ts:1–14，不能仅用一次动态 import 成功证明恢复。

### RM05 · 视觉基线冻结早于采样器补齐，仍有未分配的 E2E

P:19–22、S:118,127 先冻结，12:19,37 才修 widths，15:36–39 却要双版本全维度比较。`scripts/visual.mjs:14–18,28–53,62–74` 接受命名与主题，但 `tests/visual/visual.spec.ts:39–52,73` 常规宽度为 1440，交互态另限 claude。`tests/visual/widths.spec.ts:19,26–46,60–77` 没有 719、720、1079、1080，主题写死 claude，且只扫描旧路径的 CSS 媒体查询，两侧各有一个宽度就算覆盖。`a09-matrix.spec.ts:25–51,182–205,248` 的 H5 是 320/390，其他宿主 820/1280，部分字号放大仅候选执行。传四主题参数不能为旧基线补造不存在的图。

**修订。** 给冻结检查点前置同一版本的取证工具，先在保留的旧构建上采齐，后在候选构建原样运行。以构建 SHA、构建日志、工具版本、宿主、实际容器宽度、主题及明暗、密度、动效、字号与场景建键。区分像素对照、计算样式、操作回读和仅候选新增场景。校验键集合，缺基准单列，禁止拿候选刷新基准。扩展扫描至新 primitives/layout/surfaces/shell/features。JS 档位和容器查询须实测边界，不能靠扫描 min-width 推断。没有两份不同的真实构建身份时，双 SHA 项明确未完成，不能擅自提交来制造身份。

06:8、07:8、08:8、09:8、10:8、12:19 明列的 spec 路径存在，仍漏 `tests/e2e/workflows/keepalive-lru-settle.spec.ts:113–116,152,172` 的嵌入式入口和依赖优化、`knowledge/explorer-first-listing.spec.ts:67`、`workflows/notes-knowledge-view-first-use.spec.ts:12` 的旧源路径。分别交 06、07。另在 09、11 点名 `ssh/{invited-journey.spec.ts:2,remaining.spec.ts:7}` 的 Host 类型和 `workflows/git-credentials-package.spec.ts:7` 的 EngineClient。扫描旧 title、键盘、触控与源码选择器，逐条分配，避免“等业务 E2E”遗漏。`playwright.config.ts:4–8` 与 `package.json:17–18` 分开 packaged。15:35 的如实移交符合要求，但移交记录不能计入 AC16 通过数。

### RM06 · PR 正文与随包样例的脚本有设计，实际消费顺序未定

13:22–26,42、14:6,23,28,34 约定了字段和正反例。L:113 的根命令未传正文，`.github/workflows/ci.yml:61–69` 只跑普通 lint，12:35 指定的第 254 行是 vendor 目录检查。按现有顺序，手工传空 PR 时测试能正确失败，但 PR 本身可以永远只得到“本地矩阵”结论。01:39 的 action、I:16 与 13:24 的 handler 也未声明稳定关联，W/shortcuts.ts:2–15 的 action 现在是说明文案。`scripts/check-plugin-manifests.mjs:477–487,519–536` 应继续真正装载双方注册表，不得只比对硬编码数量。

12:37,43 先跑迁出的测试，14:23 才获新文档样例测试写权，13:6 与 14:6 允许并行。`scripts/ui-author-fixtures.test.mjs:29–34,153–162` 直接读文档与旧 oxlint.json，迁移后要同时有新规则、新示例和新路径。`apps/desktop/scripts/before-pack.cjs:6`、`after-pack.cjs:28` 与 `apps/server/scripts/package.mjs:49,70` 的打包钩子也没有包含在 `package.json:14` 的桌面 build 命令中。14:24 要实测，15:18–45 未列独立打包证据入口。不能让实施者越过根 AGENTS 的测试职责。

**修订。** 02 固定校验协议，12 交加载器和 CI 接线，13 固定生成配置、对账工具及快捷键 handlerId 与处理器关系，14 单写文档、模板和样例测试。可加 13 → 14，或明确 14 最终验证依赖 13 完成后的汇合点。根 test 清单在测试文件就绪后一次切换。PR 上下文从真实事件读取正文作为数据传给 `--pr-body`，正文为空也要运行，非 PR 场景诚实报告本地模式，附缺行及只有模板的工作流反证。保留 `scripts/check-ordinary-e2e-workflow.test.mjs:93–102` 对现有串行步骤的约束。15 由 Lead 另列真实 bundle、桌面/服务端打包或 CI 同版本证据、`packages/vault/src/bundled-skills.ts:10–25,93–124` 索引与摘要、隔离库首装再同步及离线手册核验。明确 `skills/huhu-guide/` 是只验读还是需要改源，若需改源则加入 14:8。无产物的项记未运行。

## 四、三项 Minor

1. **RN01 · 计数和文件指针。** L:149–153 实列 6 个旧 Lint、7 个旧检查／策略／预加载、16 个原地更新和 3 个新增，即 29 个既有生产脚本与 3 个新增。152 行标成 14，另有 RM04 的字体消费者待纳入。根 `package.json:11` 显式执行 12 个 scripts 测试和 1 个 editor 构建测试。S:116、P:126 的“≥25 脚本单测”不得从生产脚本数推得，分别记录脚本、测试文件与实际断言数。12:19,36–37,45、L:153 应改为 `apps/engine/test/plugin-manifests.test.mjs` 和 `write-boundaries.test.ts`，前者由 Vitest 导入。`ok-css-build.test.mjs` 在 12:37,43 是迁断言还是原地更新须统一。12:37 的桌面 5 件也不足，另见 `apps/desktop/test/{host-ui-contract.test.ts:9,math-renderer-assets.test.ts:10,workbench-theme-css.test.ts:54,resource-tree-feedback-link.test.ts:12,fixtures/link-resource-tree.mjs:7,fixtures/notice-presentation-owners.mjs:8}`。F:17 的生产统计过滤测试，实际 `scripts/check-source-size.mjs:21–32` 并不排除 src 下共置测试。
2. **RN02 · 权威目录与票据索引。** A:116,126–188 实列 12 个直接目录，10 是排除 styles、vendor 后的代码目录数，需明确两者检查归属及 fonts 落点。R:30 的 contracts 全包零 Node 与 `packages/contracts/package.json:15–22`、`src/renderer-assets.ts:1–3`、`src/execution-receipt-engine.ts:1` 的 Node 专用出口不同，应限定为前端可达子图。12:17 的第 16 个名字 deferred 实指 U/components/deferred-ui.tsx，不能据此漏掉 U/theme.ts、appearance-rules.ts 及 `packages/ui/package.json:21–30` 的旧映射。补逐键保留、删除和替换清册。F:68 的 Compiler 决策是 D11。R:92、P:101 把类型负测写成 13 迁移，实际写者应为 03，13 只复核。
3. **RN03 · 配置与计量口径。** L:69–75 的 24 个内置规则中，21 个带前缀的键可在安装版 Schema 原样找到。另三个仅找到 `no-new`、`no-unneeded-ternary`、`no-warning-comments`（O/configuration_schema.json:5111,5488,5744，O/dist/index.d.ts:1107,1144,1167）。配置类型还有索引签名（1711），不宜据此断定 `eslint/` 前缀运行时必错。采用 Schema 明列键或补三条实际触发证明，保持 `oxlint.json:14–19` 的 todo/fixme anywhere。L:104、I:100 需给出相同的空白折叠、组合符、emoji 序列和全角标点权重样例，覆盖 160/161，动态 ReactNode 另走实机验收。

## 五、依赖、分母和验收追踪

### 15 票依赖边逐票复核

P:60–80 与各票“直接依赖”一致。下表列出全部 21 条有向边的终点及前驱。按 01–15 排序每条边都从小号走向大号。冻结检查是外部前置条件。此结论只适用于显式图。

| 票 | 直接前驱 | 票据证据与实际交付条件 |
| --- | --- | --- |
| 01 | 无 | 01:9–14,42–48，先冻结，纯契约及真实入口见 RB01–02 |
| 02 | 无 | 02:10–14,39，代码可并行，工作区清单在 Lead 第一次锁定前就绪 |
| 03 | 01、02 | 03:9–14,43–49，基座可前置，Pierre、依赖锁及候选检查范围须修 |
| 04 | 01、03 | 04:7–13,28–35，读口与绑定方向成立，补草稿作用域 |
| 05 | 04 | 05:7–12,25–33，共享模型出口、包环验收与 CSS 构建写权待修 |
| 06 | 04 | 06:5–10,29–34，测试注入表可独立交付，排除真实 builtin-registry 写权 |
| 07 | 05 | 07:5–9,24–26，核 `plugins/notes/src/ui/documents/NoteReviewDiff.tsx:1–3` 的延迟边及主图隔离 |
| 08 | 05 | 08:5–9,22–28，消费 editor、01 调度投影、04 视图槽，撤掉旧共享转导 |
| 09 | 05 | 09:5–9,24–29，核 `plugins/homecli/src/ui/WorkspaceFilesPanel.tsx:2` 与 SSH 树，桌面启动需注入 |
| 10 | 04 | 10:5–9,21–31，ECharts 与 Mail 编辑独立，真实附件值保留 |
| 11 | 05 | 11:5–9,19–26，排除 05 模型与配套测试写权，消费真实模型导出 |
| 12 | 06、07、08、09、10、11 | 12:5–19，六路汇合，须同批闭合包清单、图、宿主、构建和删旧测试 |
| 13 | 12 | 13:9–16，根门禁与旧引用删除合并，接管干跑后的有名修复清单 |
| 14 | 12 | 14:5–9,23–28，新样例与 PR 验收实际还需 13 的工具 |
| 15 | 13、14 | 15:5–12,36–45，补冻结采样器同版、独立随包证据、缺项不作通过 |

### 再计数与零兼容对账

- **生产文件。** 按 F:17 的生产口径读 LF 字节，11 个插件为 206 TS + 409 TSX、121,316 LF，63 CSS、11,588 LF。W 为 123、21,426 LF、49 CSS，WA 为 15、1,696 LF，U 为 127、16,832 LF、154 非生成 CSS。逐个文件名及原 LF 对照 03:17、06:13、07:12、08:12–13、09:12–14、10:12–14、11:12，匹配 5+4+8+9+21+10+2=59，未漏未重。W/AutomationPlanFields.tsx 638 归 08，U/components/TerminalView.tsx 721 归 09。保留 E/rich/RichMarkdownEditor.tsx 774 单列，不得在原路径增长，不得换路径套用旧基线。
- **类型与共享边。** 解析 import、export-from、import type 表达式与字面动态导入，按所在文件归一相对目录。对照 01:21、F:23–34，按文件/语句列于下表。85 条均为类型边。shared 目录为 254/424，另计 Tools 的 4/4。六条 manifest 分别来自 automations、homecli、notes、ssh、tasks、versioning。11 份 `plugins/<id>/package.json` 自第 7 行起均有 ./engine 与 ./manifest，另有六个 ./shared 和两个专用出口。删除时以实际键和消费者为准。

| 插件 | 至 engine | 至相对 shared | 现有非 UI 出口中除 engine、manifest 之外的键 |
| --- | ---: | ---: | --- |
| automations | 0/0 | 6/6 | ./shared |
| homecli | 14/15 | 57/101 | ./shared |
| ledger | 0/0 | 40/80 | 缺 ./shared |
| mail | 18/25 | 15/20 | ./desktop-attachments，缺 ./shared |
| mcp | 0/0 | 2/2 | 缺 ./shared |
| notes | 0/0 | 22/29 | ./shared |
| safe | 3/3 | 1/1 | 缺 ./shared |
| ssh | 15/22 | 77/136 | ./shared |
| tasks | 7/9 | 23/33 | ./shared、./home-widget |
| tools | 4/4 | 4/4 | 缺 ./shared，当前为单文件 |
| versioning | 6/7 | 11/16 | ./shared |
| 合计 | **67/85** | **258/428** | 6 个已有，5 个待补，2 个专用出口 |

- **必须按值保留。** `plugins/mail/package.json:9` 对应 `apps/desktop/src/main/mail-attachment-picker.ts:11–14,88` 与 `apps/engine/src/mail-desktop-attachment.ts:11–15` 的选取和复验。`plugins/tasks/package.json:10` 对应 `apps/engine/src/builtin-engine-registry.ts:49`。保留这两个在用出口符合零兼容要求。11 份贡献清单数组实计模块 11、设置页 6、首页卡片 6、命令 10、能力声明 690，另有 3 个 fileKinds。不得把能力条目数当作已验证的独立处理器数。
- **禁用与类型测试。** 13:14–16 的路径与行号全部匹配 14 处旧 ID，分布于 8 个插件、12 个文件。原 `packages/ui/test/author-button.type-tests.tsx:6–88` 的 24 个指令均待补理由，断言还含 variant、aria、根出口及专用入口，不能只保留 className 两例。`className?: never` 删除后若接口依旧没有此字段，直接 JSX 仍可能因多余属性而报错。负测应选可证明放宽的签名变体和有效其余 props，验证只撤该限制会触发预期的未使用指令。
- **回放与删旧。** 以 `docs/upstream/ok-parity/orca-replay.json:1–9` 的相对 target 对当前 `plugins/notes/src/vendor/orca/pdf/` 重算，13/13 文件摘要相同，目录也是 13 件。07:24–26、12:35 处理 `scripts/ok-patches.mjs:168–208` 四个适配映射和五个测试文件，两数含义不同。新目录验相同文件集、摘要及相邻未登记文件，禁止用整树忽略代替。该结果仅适用于迁移前原件。

### S1–S10 与 AC01–AC18 的证据链

| 规格及计划行 | 已有验证入口 | 修订后才能签收的部分 |
| --- | --- | --- |
| S1 · AC01–03 · P:111–113 | manifest、图、编译与 Node 装载 | RB01–02、RB04、RM03。AC01 还要求删除 oxlint.json，P:111 应含最终切换票 |
| S2 · AC04 · P:114 | tsc 负测、Tooltip 与 Safe DOM | RM02–03，保留 Shadow DOM、禁用原因和秘密残值测试 |
| S3 · AC05 · P:115 | 04 跨档、09 多窗和 12 产物负测 | RB05，Web 共享链接和桌面懒导入分别证明 |
| S4 · AC07 · P:117 | 10 项 CSS、无效禁用与 OK A/B/C | RB06、RM04，补 P:117 漏列的 05 编辑器样式写者 |
| S5 · AC08 · P:118 | 会话、权限与断线演算 | RB05、RM02，区分库绑定与可用连接 |
| S6 · AC09 · P:119 | 方向算法、复制、截断与物理留白 | 语义槽和计算样式互证，RM05 的窄屏样本 |
| S7 · AC10 · P:120 | 声明加载、对账与真实动作直调 | RM06，实际 PR 入口与处理器映射 |
| S8 · AC16–17 · P:121,127–128 | 分级确认、离场守卫、焦点、双端与视觉 | RM05，把采样工具从 12 前置到冻结前。S:84 的文案也对应 AC09 |
| S9 · AC11–15 · P:122–126 | 跟踪行数、类型覆盖、Knip、构建、全量测试 | RB01–06、RM02–05，补混合测试、字体及阶段性构建前提 |
| S10 · AC06、AC18 · P:116,129 | 标准插件、删除反证、文档与随包验证 | RB03、RM01–02、RM06，AC18 补实际执行接线与打包证据归属 |

## 复审建议

先修包清单与真实装载闭包，再统一门禁切换和删旧测试写权。随后把会话时序、OK 转换与字体首绘写进可执行反例，最后在冻结前固定验收工具。下轮以相同 23 份正文和新旧路径对照表复审。未解决的 6 个阻塞及 6 个重大问题清零后，才具备按票直接实施的条件。本轮结论仅针对设计，不代表对产品构建或发布的验收。
