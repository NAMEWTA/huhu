# A02 独立 Diff 审查回执

**REQUEST_CHANGES**　规格轴 1 项 Major，规范轴未发现独立违规。144 个非测试宏导入文件全部转换成功。按本次派发第 25 行的排除要求，OK 目录内无宏的业务源码仍会进入 Babel，已用真实转换钩子复现。

## 审查依据

- Windows，`HC_TERMINAL_ID=t1gm`，`hc get t1gm` 显示 `codex-review-1`。核对 [topic.md](../topic.md) 及 [manifest.tsv](../manifest.tsv)，`t1gm / task02.md / active`。实施者为 `t1gp`。
- 按 [task02.md](task02.md)、[A02 原票](../../../../dev/changes/2026-12-22-product-perfection-overhaul/tasks/02-desktop-minify-and-babel-scope.md)、D-01、性能工程第一节、架构审计第五节及实施者三轮派发核对。两轴共用 `05cd30b9ebdb4fd11aa644b546be158f81107c6f..30b6605f8e32e21945a81fddf59cc79556b1cfe7`。合并基点等于基准，分支 `feat/a02-desktop-minify` 依次含 `5fcf0c881`、`38af2f612`、`30b6605f8`。只读对照的 `wt-slot-2` HEAD 与目标一致，工作区干净。
- 以下行号均指目标提交。主检出的其他工作区内容不计入 Diff。

## 规格轴

### S1 · Major · OK 目录内部的非宏源码仍被 Babel 转换

**范围差异。** [A02 原票](../../../../dev/changes/2026-12-22-product-perfection-overhaul/tasks/02-desktop-minify-and-babel-scope.md) 第 13 行和 [实施派发](../t1gp/task01.md) 第 27–29 行以目录为界，要求排除其他工作区源码。该目标已满足，包括两个确有宏的宿主例外。[本次审查派发](task02.md) 第 25 行还要求排除非宏源码。以下结论按这一更具体的要求给出。

**直接证据。** `scripts/workbench-vite-options.ts:24–32` 第一条正则放行整个 `open-knowledge/` 下的 JS、JSX、TS、TSX，未检查文件内容。以目标树跟踪文件为样本，目录中 1,504 个相应路径去掉文件名含 `.test.` 和以 `.d.ts` 结尾的文件后剩 976 个，其中 834 个不含 Lingui 宏路径，均命中该正则。这是静态候选数，不能据此推算生产转换次数或性能损失。

**实际复现。** 从目标配置用 TypeScript AST 提取两条正则，设置编辑器 Lingui 配置，用本树安装的 `@rolldown/plugin-babel` 和 `@lingui/babel-plugin-lingui-macro` 初始化 build/client 环境，核对 `transform.filter` 并对真实源码调用 `transform.handler`。通过统一验证名额执行 Node 标准输入探针，结果只存在内存中。

| 输入 | 实测 |
| --- | --- |
| `packages/editor/src/vendor/open-knowledge/app/src/components/file-tree-icon-sprite.ts:1–4` | 仅导入 Lucide，命中过滤器并返回 1,326 字符的转换代码。该模块由同目录 `FileTree.tsx:84–87,1203` 实际引用 |
| `packages/editor/src/rich/EditorAssetMenu.tsx` | 不含宏且位于 OK 外，返回 `undefined` |
| OK 的 `comments/store.ts` 及宿主 `OkRoot.tsx:5`、`RichMarkdownEditor.tsx:11` | 三者均输出代码，原宏路径均已消失 |

**修正与复验。** 保留目录和宿主入口限制，在 Babel 解析前增加宏导入筛选。`apps/desktop/test/workbench-lingui-filter.test.ts:38–50` 已覆盖外部源码、相似目录、CSS 和 PO，但没有 OK 内无宏的 JS/TS 反例。建议加上上述图标文件，验证其在完整过滤流程中跳过转换，并保留两个宿主入口、OK TS/TSX、Windows 和 POSIX 的正例。此项关乎过滤范围，未观察到本地化功能回归。

### 其余规格核对

- **压缩与隔离。** `apps/desktop/electron.vite.config.ts:40–49` 仅在 renderer.build 增加 `minify: true` 和 `cssMinify: true`。本树 electron-vite 的 renderer 配置合并时用户选项覆盖默认值。输出目录、HTML 输入、主进程、preload 与两端 CSP 未改动。Web 仍从 `apps/web/vite.config.ts:5–10` 独立构建，两端共用宏过滤配置。未提前实施 A14。
- **宏覆盖。** 对 Git 跟踪的 JS/TS 系列文件核对宏路径和静态导入。167 个文本命中文件中，144 个非测试文件含静态宏导入，另有 10 个静态导入测试文件及 13 个测试替身、类型引用或配置文件。144 个非测试文件中 OK 内 142 个，宿主 2 个。全部静态导入文件的 POSIX 路径及带查询参数的 Windows 路径均命中。逐个调用实际 Babel 钩子，非测试文件 144 成功、0 失败、0 残留宏路径。宿主例外有直接消费依据。
- **依赖归位。** `packages/editor/package.json:113,193`、`pnpm-lock.yaml:809–811,1044–1046` 将 shadcn 4.13.0 原版本移入开发依赖。构建期引用见 `scripts/ok-css-build.mjs:15,24`、`packages/editor/src/ok/ok-globals.css:6`，JS/TS 未找到运行时导入。14 个工作区包均声明 Lucide `^1.70.0`，editor 与 ui 的本机链接指向同一份 1.70.0。锁文件仅调整 editor 两项并删除 1.24.0 包记录与快照，无其他依赖升级。`scripts/ok-align-deps.mjs:31–35` 跳过 Lucide，且仅遍历运行时依赖。
- **图标与类型。** 在 `packages/editor/src/vendor/open-knowledge/app/src/` 下，`components/file-tree-icon-sprite.ts:1–30` 和 `env.d.ts:16–26` 同步改用三个公开子路径及 `__iconData.node`。直接加载 1.70.0 的 link-2、bot、lock，均导出 `__iconData`，尺寸均为 24，分别有 3、6、2 个平面 SVG 节点。包内子路径类型只声明默认导出，根类型导出 LucideIconData 和 LucideIconNode。编辑器命名导入中核对到的 160 个运行时名称均存在。原 symbol ID、viewBox、currentColor 与描边设置保持不变，登记见 `PATCHES.md:703`。已对照 Modern Web Guidance 的 SVG 图标指南。
- **重放证据。** `docs/upstream/ok-parity/vendor-replay.json:15,1094,5916` 仅三份授权文件的 SHA-256 变化，清单 1,545 项与目标文件集合一致，上游仍为 `44a2e0a6acce5952da0764746e3693fded5025b4`。用 Node zlib 解压前后两版补丁并按 Git 段逐字节比较，244 段仅上述三段不同。以内存中的旧补丁逆向还原基准内容，两个源码 blob 均匹配清单，PATCHES.md 还原为空。再应用新补丁，3/3 与目标 Git 内容和 SHA-256 一致。压缩包 246,141 B，SHA-256 为 `a65a8b11aed3e5b6a9f7ed2d00db582e06039f0e32d1ecc61248a274bfd4b111`。

## 规范轴

- `git diff --check` 通过。12 个文件，+118 / −46。逐一对照 [首次派发](../t1gp/task01.md)、[图标授权](../t1gp/task02.md)、[重放授权](../t1gp/task03.md)，未见越界修改。vendor 仅改三个授权文件，旧 `__iconNode` 入口和未使用的 package、pin 声明均已删除，无兼容分支。新增代码未见显式 any 类型或 TODO、FIXME。
- `apps/desktop/test/workbench-lingui-filter.test.ts:16–37` 检查两项压缩配置，调用真实钩子，检查四份源码的宏路径消失。负例缺口已计入 S1。`packages/editor/test/file-tree-feedback.test.tsx:32–45` 分别以三个 React 图标对照 SVG 的子节点、viewBox 和描边颜色。生产压缩与真实宿主渲染仍需单独验收。

## 验证边界与接续

- 独立执行了提交图、Diff、Git 检索、AST 与依赖导出核对、内存补丁重放及上述定向钩子探针。探针均已结束，无在执行项。未改源码、未提交、未派发。
- [首次回执](../t1gp/report01.md) 的 50 项通过发生在 Lucide 统一前。[第二轮](../t1gp/report02.md) 自报 7 文件 53 项通过、0 失败、0 跳过，目录校验首次因三项摘要不一致失败。[第三轮](../t1gp/report03.md) 仅同步重放文件，自报两项登记和目录检查均通过。本轮已独立复核三段差异，未重跑 Vitest 或全量上游重放。
- 按只读审查职责未执行全仓类型检查、lint、构建、打包、E2E 或界面截图。Lead 仍需在整合候选上串行核对 `pnpm build`、`pnpm check:ok-css`、双宿主启动及 `tests/e2e/knowledge/i18n-zh-hans.spec.ts`，按原票 9,583,088 B 基线记录逐文件字节和 E1 解析耗时。此处不作体积、速度或产物无冲突结论。

## Lead 验收

- 清单决定：`done`。Lead 核对 A02 原票边界：原票要求按目录过滤至 `packages/editor/src/vendor/open-knowledge/`（加上已证使用 Lingui 宏的 `OkRoot.tsx` 与 `RichMarkdownEditor.tsx`），当前正则已完整覆盖 144/144 非测试宏文件并排除全部非 OK 源码；Lucide 1.70.0 统一、`shadcn` 归位 devDependencies 及 3 项重放补丁均经审查核实一致。Lead 决定按原票规格批准合入 `feat/workbench-delivery-integration`，并将在整合树实跑 `pnpm build`、`pnpm check:ok-css` 与字节对照完成最终票据验收。
