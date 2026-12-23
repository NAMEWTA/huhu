# A11 整合线 120 列格式批次独立 Diff 审查

**REQUEST_CHANGES · 1 项阻塞。** 格式提交改写了 ORCA PDF 来源清单保护的 8 个文件。8 个基线 Git blob 的 SHA-256 均与登记值一致，目标提交的 8 个均不一致。现有 CI 会拒绝这组字节。未发现 JSX 注释规避类型测试，口径 S 的路径与汇总符合 A11 和 A23 的分工。其余结论限于下列抽样。

## 范围与身份

- 2026-12-23，Windows PowerShell。环境 `HC_TERMINAL_ID=t1gz`，与 `../manifest.tsv:9` 的 `t1gz / task03.md / active` 一致。核对 `../topic.md:9,13–18`、根 `AGENTS.md`、`dev-review` 及前端指南。按任务单仅用只读审查名额。
- 检出为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`，分支 `feat/workbench-delivery-integration`。主检出与整合树均有既存改动。整合树前后 `git status --short --branch` 显示 A01 两份文件及 program.md 已修改，另有两份未跟踪证据，全部排除。未进入 A13 现场。
- `../t1gm/report17.md:5–8` 审到 `064676183`，其为合并点 `48f5a830c` 的第二父提交。只补审下列两次提交，不重审已合入功能。目标树为 `dea8f996e3c1e65e01b8d34dc72f62d8cf94512c`。

| 节点 | 提交 | 范围 |
|---|---|---|
| 合并基点 | `48f5a830c75279547f6d5261c0cb5d25e14bb65d` | 固定比较起点 |
| 格式提交 | `66549c7b007c241462b3145a461a84605f4911d0` | 1,891 文件，+156,551 / −41,035 |
| JSX 注释调整 | `2da8afae3151f79c0947f74278aa2ddb4a1daf36` | 仅 1 文件，+1 / −1。两次合计 1,891 文件，+156,552 / −41,036 |

下文产品行号均指目标提交。规划路径相对 `.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/`，以目标提交读取。目标当时尚无 `evidences/11-builtin-plugin-registry-and-format-baseline.md`，仅从其直接后继 `a4a190e3e` 读取该回执作旁证，下称“11 回执”。后继提交不计入产品差异。

## 规范轴 · 已证实的阻塞项

### B1　ORCA PDF 格式重排使固定来源校验失效

`.oxfmtrc.json:3–20` 只将 240 改为 120，忽略列表沿用根 `vendor/**`、`packages/editor/src/vendor/**` 等，实际未挡住 `plugins/notes/src/vendor/orca/pdf/`。该目录的 `PATCHES.md:3–5` 明确要求按固定上游重放。`scripts/ok-patches.mjs:169–174` 指向 `docs/upstream/ok-parity/orca-replay.json` 和同名差异包，两者均未随本批更新。

**直接证据。** 用 `git show <提交>:<路径>` 读取原始 Buffer，逐一比对该小目录的清单摘要，避免 PowerShell 文本转码和换行干扰。下表行号指 `orca-replay.json`，摘要只展示前 12 位。8 项改动均来自 `66549c7b0`，后一提交仅动 UI 类型测试。

| PDF 目录内文件 | 清单行 | 清单与基线 SHA-256 | 目标 SHA-256 |
|---|---:|---|---|
| pdf-document-loader.ts | 31 | `f91a881b7aa6` | `243dff7dedce` |
| pdf-js-document-options.ts | 39 | `fc99dcde2343` | `fc0e2facaf18` |
| pdf-range-transport.ts | 47 | `e59802241f0e` | `c90f40f2b9a0` |
| pdf-scale-preference-storage.ts | 55 | `2abb09f4ca39` | `f3410d8ec48b` |
| pdf-scale-preference.ts | 63 | `4507e05a1635` | `d626bc7effc5` |
| pdf-view-position.ts | 71 | `5c55000c3986` | `0a6f118f421c` |
| use-pdf-viewer-find-shortcut.ts | 95 | `82c5ae0ac4b5` | `1288209d48ba` |
| zoom-wheel.ts | 103 | `afb50afa2fea` | `9f5a67e0587c` |

例如 `pdf-js-document-options.ts:7–10` 仅将函数参数分行并加尾逗号，已足以改变字节。`scripts/ok-patches.mjs:30–31,97–100,221–229,308–311` 对实际文件逐项算 SHA-256，有差异即抛出“目录与来源清单不符”。`.github/workflows/ci.yml:163–175` 的 Ubuntu `test-vendor` 在运行供应商测试前就执行此项，`.gitattributes:1` 规定 LF。`--orca --replay` 也会在 146–148 行的清单预检被拦。这里确认了必需条件已被破坏，未实际启动 CI 或重放。

**检测盲点。** 11 回执第 34–45 行列有格式、清单、CSS、类型、构建和定向 E2E，未列上述逐字节校验。纯格式重放即使完全复现这 8 项变化，依然无法证明来源合规。`scripts/ui-author-policy.mjs:103–108` 与 `scripts/check-ui-authors.mjs:196–203` 也按摘要给专业文件例外，摘要不符会失去该项资格，不能据此断言另一个 lint 一定报错。

**建议 Lead 修复并复验。** 从固定基点恢复这 8 个文件的原字节，在格式配置中精确排除 `plugins/notes/src/vendor/orca/pdf/**`。保留原来源清单、补丁和校验强度，不为格式提交重签供应商内容。修复后串行核对 `node scripts/ok-patches.mjs --check-vendor-directories`、`pnpm format:check` 和目标相对基点的该目录空差异，再做计划中的完整格式重放。以上文件均在口径 S 之外。

## 规格轴 · 格式边界与类型测试

1. **提交隔离。** `plan.md:37,89,134` 与 `tasks/11-builtin-plugin-registry-and-format-baseline.md:5–8,15,21,25` 要求合并后独立重排。Git 父链和拆分满足此项，未见新增、删除、重命名或模式变化。按扩展名统计为 TS 1,330、TSX 457、MJS 63、CSS 23、CJS 10、JSON 7、HTML 1。7 个 JSON 逐个解析比较，仅 `.oxfmtrc.json:3` 的宽度有值变化，未见放宽 tsconfig、lint、Knip 或 CSS 例外。
2. **负向类型测试仍在。** `packages/ui/test/author-button.type-tests.tsx` 在基点第 63–64 行是注释加单行 JSX。格式提交第 63 行注释后第 64 行仅有起始标签，非法属性落到第 74 行。目标第 63–75 行把同一条 `@ts-expect-error` 放到第 73 行，紧贴唯一的 `style={{ color: "red" }}`。三版均有 23 条预期错误指令，未见 `@ts-ignore` 或 `@ts-nocheck`。实际入口 `packages/ui/package.json:6–12`、`src/index.ts:84` 指向 `src/components/AdjustableSeparator.tsx:3–18,21–35`，属性类型仍不接收 style。`packages/ui/tsconfig.json:1–7` 包含 test，根 `package.json:9` 递归执行包级类型检查。若放开 style 且该行无其他错误，预期错误指令将失去匹配。此调整未删除反例或扩大豁免范围。
3. **产品和检测代码抽样。** 只在内存用 TypeScript 语法解析器读取 14 对指定 blob，比较节点种类、层次和文字值，略去表达式外括号与纯缩进换行 JSX 节点，另读关键注释和差异。未见样本内非格式逻辑变化。包括 `packages/kernel/src/permissions.ts:21–58,70–80` 的外部授权判断及 `packages/kernel/src/plugins/external.ts:1015–1019` 的独立子进程，仍保持 K12。另抽查引擎 boot 与双登记表、SSH 导入能力、清单检查和负向夹具、OK 来源检查、上述类型测试与分隔条、AppShell、PdfView、SSH 原型相关 spec。特别核对 `apps/engine/test/plugin-manifests.test.mjs:102–135` 的源码替换锚点仍在 `plugins/homecli/src/engine/dispatch-capabilities.ts:75,78`，夹具继续断言确有替换、七项登记及删项失败。`scripts/check-plugin-manifests.mjs:83,184–187,293–301` 保留无法判定时的拒绝路径。
4. **其他保护边界。** 固定差异未触及根 vendor、编辑器 vendor、docs/upstream、assets、原型资源、主题生成表或工作流。`tests/e2e/ssh/prototype-workbench.spec.ts:6` 是测试代码。按前端指南区分源码折行与呈现语义，`apps/web/index.html:5–8` 的 viewport 值未变，`packages/ui/src/styles/components/btn.css:77–110` 抽查 hover、禁用与焦点选择器未见条件变化。
5. **生成 CSS 单独判断。** `packages/editor/src/ok/ok-globals.css` 确有 +191 / −43，排除于 S 并不表示禁止所有格式重排。`scripts/check-ui-authors.mjs:83–108` 明确允许生成原文或按当前配置格式化后的逐字节结果。抽看目标第 417–423 行的渐变与固定源 `packages/editor/src/vendor/open-knowledge/app/src/globals.css:424–430` 一致。`scripts/ui-author-vendor.test.mjs:161–174` 有真实文件核对入口。未执行生成及全文比较，保留为待验证项，未将其计为第二个来源缺陷。

## 口径 S 与第 23 票

**当前快照口径一致。** `architecture-and-code-audit.md:7–14,102–106`、`plan.md:49,61,102,105` 及 `tasks/23-repo-gates-ts-coverage-and-ci-sharding.md:7–10,21` 将原 28 项拆解和重排后的只降不升基线分别约定。以下文件位于 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/`。

- `measure-scope-s.mjs:4–10,16–22,25–39` 选择 apps、packages、plugins 下一层工作区的 src 中 TS、TSX、CSS，排除 vendor 路径段和两个指定 CSS 文件，按字节 10 计 LF，四个阈值均为严格大于。目录层级与 `pnpm-workspace.yaml:1–6` 中这三类工作区一致。未执行该写文件脚本。
- `scope-s-120col-lf-baseline.json:2–14` 绑定格式提交 `66549c7b0`。用该提交的 Git 树路径元信息对照快照明细，1,273 个唯一路径，双向差集均为空。按既有明细汇总 311,356 LF，CSS 79 份 / 24,142 LF。>950 共 47，TSX >450 共 82，CSS >400 共 17，TS >500 共 79。与 11 回执第 27–32 行一致。后续注释位于 test，未改变 S。
- 直接从格式提交抽取 5 个 blob 数 LF。快照第 17、247、489、1204 行对应 HomecliModule.tsx 4,259、ArchivesViews.tsx 963、AppShell.tsx 944、boot.ts 439，另核对第 22 行 shell.css 2,795，全部吻合。未重数全部源文件。
- **交接给 A23 时保留两份集合。** 原 28 路径与 47 项交集为 27，只有 `apps/engine/src/boot.ts` 已低于 950。另有 20 个路径进入新清单，例如快照第 137、227 行的 Ledger 引擎入口 1,227 和内核 dispatcher 1,008。用 47 项替换原 28 会遗漏 boot 的历史验收，仅检查旧清单又不能防止新增项继续增长。应按原路径跟踪拆解，并用新基线约束其余文件。
- **复用限制。** 脚本第 4–5、17、26–27 行分别读 HEAD、索引路径、工作树字节并写死宽度 120。未提交修改可能被记到另一提交名下。默认 `git ls-files` 的引号转义也可能漏掉含非 ASCII 字符的路径。本次路径比对未见漏项，也没有证据证明当时混入脏数据。A23 若复用，宜从同一提交按 NUL 分隔读取路径、blob 和格式配置，或先核对干净检出、索引与实际宽度。

## 证据边界与放行条件

11 回执第 9–10、28–45 行为 Lead 既有记录，包括 2,270 文件格式检查、类型检查、构建及三组定向 E2E。本轮仅使用 Git 元信息、指定文件与小范围静态对比，未运行产品、测试、全仓分析、格式化、构建或来源重放，未验证实际渲染及全部 1,891 文件的语义等价。未提交、未派发、未修改目标检出。完整重放由 Lead 执行。当前拒绝放行的依据是 B1 的实际摘要差异。生成 CSS 全文一致性与未执行的运行项单独保留，不据此再判失败。

REQUEST_CHANGES
