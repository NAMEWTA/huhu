# A23 · 23 全仓 TypeScript 覆盖收口、行数 Ratchet 门禁、合规校验整合与 CI 4 分片提速 · 验证进展（未签收）

## 2026-12-29 23:21 · 本机复查证据目录、上游清单与原生控件

Windows x64 D 盘独立桌面。`d4b597fe1` 干净检出运行 `node scripts/check-development-evidence.mjs`，`q806-ci-old` 失败，检出两个不应进入报告目录的 PNG 和无法匹配原票的 design.md。`5b9e50a6e` 按同名票据重定位报告，保留已核字节的图片和原先提交的链接。`71244fa9f` 干净检出 `q806-ci-docs` 同命令通过，58 项 Change、731 对票据与报告。日志 SHA-256 `fbeed1fb3aa08c14b9e7e0983897aa7f8545ad0fc67e7d8667a6bf077b70ca5d`。

`d4b597fe1` 上 `q806-vendor` 的 `node scripts/ok-patches.mjs --check-vendor-directories` 与 `q806-ui` 的 `node scripts/check-ui-authors.mjs` 分别通过。均限媒体拆分前的源文件。本轮未请求新工作流。

## 2026-12-29 22:34 · 最新远端整合线的原始失败

只读 [CI 52464691186](https://github.com/NAMEWTA/huhu/actions/runs/52464691186)，提交 `4002c21b5b8d621435808127e4b887ff8950db1f`。未派发或重跑工作流。远端整合线未变，远端主线为 `e39ebed9837c907720598d0b2973623c03ff6b5c`。该主线的 [bench](https://github.com/NAMEWTA/huhu/actions/runs/52288354396) 不能替代普通 CI。

- [上游目录校验](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739222) 在 Open Knowledge 的 `PATCHES.md` 和 `app/src/editor/extensions/JsxComponentView.tsx` 停止。[Windows 第一片](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739806) 因该文件的原生按钮检查失败。[macOS 第一片](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739799) 首败为 lint。整合线已更新来源清单，但这轮媒体视图改动还需重新生成并重验目录、回放和组件检查。
- [Linux 第一片](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739601) 的 `node scripts/check-development-evidence.mjs` 拒绝事务所 Change 中没有对应票的原型报告和两张组件运行截图。`5b9e50a6e` 将原型记录集中到 [v5 走查](../2026-12-28-accounting-firm-books/prototype-v5-verification.md)，[工具报告](../2026-12-28-accounting-firm-books/evidences/09-tools-plugin.md) 保留原始提交链接。D 盘已有的两份截图与 `7d82f8f45` 逐字节相同。未改该项目的计划、原型或实现。门禁待复跑。
- 其余 9 项均在实机套件失败，执行身份核对随之失败。[总覆盖核对](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162324681354) 也失败。第一片没有对应的实机结果，不计为跳过或通过。

| 平台与分片 | 通过 | 失败 | 跳过 |
| --- | ---: | ---: | ---: |
| [mac-2](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739657) | 213 | 12 | 100 |
| [mac-3](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739720) | 176 | 10 | 214 |
| [mac-4](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739724) | 307 | 14 | 85 |
| [ubuntu-2](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739800) | 235 | 3 | 87 |
| [ubuntu-3](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739767) | 189 | 3 | 208 |
| [ubuntu-4](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739905) | 326 | 11 | 69 |
| [win-2](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739730) | 227 | 1 | 97 |
| [win-3](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739868) | 181 | 4 | 215 |
| [win-4](https://github.com/NAMEWTA/huhu/actions/runs/52464691186/job/162301739682) | 310 | 5 | 91 |

按相对文件名、套件名与用例标题匹配，保留报错的嵌套步骤。63 次失败对应 53 个用例。Windows 有 10 个，另有 35 个在既往 Windows 套件中实际执行，其余 8 个在该套件中跳过。这里仅用于选例。`final488-e2e` 是更早的 `c9c7952d4`，不能作为这次修正的通过证明。

Windows 原始位置为 `agents/homecli-workbench-tools.spec.ts:113`、`knowledge/explorer-first-listing.spec.ts:197`、`knowledge/journey.spec.ts:300`、`knowledge/remembered-passages.spec.ts:8`、`workflows/plugin-center-layout.spec.ts:52`、`workflows/t3-ui-05-workspaces.spec.ts:10`、`workflows/tasks-layout.spec.ts:1417`、`workflows/ui09-touch-targets.spec.ts:626` 390、`workflows/ui09-touch-targets.spec.ts:626` 1280、`workflows/workbench-pages.spec.ts:294`。D 盘 `temp/skills-hub/dev/2026-12-26-delivery-0948/` 的 `q805-win.txt`、`q805-portable.txt` 分别为 10 项和 35 项。用当前 Playwright 收集清单逐项核对，单 worker 在独立桌面执行，保留首败。其他平台留正式推送和发行回读。

## 2026-12-29 21:41 · 源码规模脚本正反例

Windows x64 D 盘独立桌面，干净检出 `903eaf6f96b7848cbf0e55bcf4bd4ee08191ed4a`。`q794-source-size-test` 运行 `node --test scripts/check-source-size.test.mjs`，7 过、0 败、0 跳过。含错误比较基线、旧债转移、错误报告配对和原始采集文件等反例。`q794-size` 的 `pnpm check:source-size` 及 `q794-prior` 按前节方法对 `e39ebed9837c907720598d0b2973623c03ff6b5c` 比较均通过。2065 个文件、365763 LF，原 28 项均不超过 950，当前最大 947。日志 SHA-256 `e7ec8e4f6a9c42d38aabae2a8ff1d157af75589b292e9f640dac570a33b89f2b`。未触发远端工作流。

## 2026-12-29 · 双亲合并树的规模门槛

`f4df5553628bcf6ec91b778789021e397c26811a`，Windows x64 D 盘。`q769-size` 发现编辑器 781 行超过 779 行。按属性职责调整后，`q772-size` 在合并差异上执行 `node scripts/check-source-size.mjs` 通过。`q773-prior` 在干净提交上调用同脚本 `selectBase` 和 `audit`，以 `origin/main` 的 `e39ebed9837c907720598d0b2973623c03ff6b5c` 模拟主线推送前后对比，2064 文件、365558 LF、0 越界。`snapshot` 从 `81ed9dc1d` 回查原 28 份，全部仍有原路径且不超过 950 行。当前最大 947 行。[三插件逐项结果](19-flagship-notes-tasks-automations-polish-and-split.md)。日志 SHA-256 `aa6a2f67414fc9b91a5076e819d03625ea80d4c223d142e5e9e7691b9d4dedf6`。未触发远端工作流。

## 2026-12-29 · 实际分片清单逐项比对

`24ad070ab` 干净检出。Windows D 盘独立桌面依次 `pnpm e2e --list --workers=1 --forbid-only --reporter=json`，再与 `scripts/e2e-shards.mjs` 的 `discoverSpecs`、`planShards` 所列四份 `--test-list` 分别核对。`q749-list-files`、`w749-inventory0` 至 `w749-inventory4`、`q749-compare` 均退出 0。四片文件数 69、69、68、69，用例数 462、321、538、323。`collectReceipt` 核对每片后，联合 275 文件 1644 条按文件及用例 ID 排序，等于完整普通清单，无遗漏或重复。未分片清单 SHA-256 `34a520b952da53b3147d83aa9db67bbe88455b55c5c9467869afb728da9f149b`。这是用例发现，未执行测试，安装包另计。候选变更后仍要核对。

## 2026-12-29 · 规模、分片和样式校验复核

`c6b02a6fb` 干净检出，Windows x64，D 盘隔离桌面。`q720-build`、`q720-web` 依次运行 `pnpm build` 和 `pnpm --filter @huhu/web run build`，桌面、共图 Web 和独立 Web 产物通过，仍有大分块提示。`w720-noenv` 在未指定构建目录时两项基础控件 CSS 用例均跳过，已交 A14 续验。该结果不计入下表。

`q722` 用 `node --test --test-concurrency=1` 串行运行下列 `scripts/*.test.mjs`，Windows 注册 100 项，100 通过，无失败或跳过。Linux 系统才注册的 `tar.gz` 正反例未在本机执行，仍需在最终推送和发行时核对。

| 脚本组 | 通过 | 检查范围 |
| --- | ---: | --- |
| `check-source-size` | 7 | 固定基线与违规输入 |
| `e2e-shards`、`check-ordinary-e2e-workflow` | 21 | 分片重复、缺漏、平台与尝试身份。仅脚本契约 |
| `check-css-layers`、`check-ok-class-collisions`、`ok-css-build` | 48 | 类名前缀、直接导入、所有权、生成和冲突反例 |
| `renderer-projection` | 24 | ASAR 真包夹具、资源清单、缺少读取器、越界与同长字节篡改 |

真实命令 `node scripts/check-css-classes.mjs` 1748 类、13 例外。`check-css-layers.mjs` 273 文件、1 白名单，`check-css-ownership.mjs` 29 例外。`check-ok-class-collisions.mjs --desktop` 成功。真实插件清单正反例见下节。此处未把 ASAR 夹具当作待发行包。

`q722-sizecli` 用 `node scripts/check-source-size.mjs` 核对 `66549c7b0` 及本地父提交。`q722-prior` 读取 Git 对象，用同一脚本的 `selectBase` 从 `origin/main` 的 `e39ebed98` 模拟本次合入比较，`audit` 返回 2058 文件、364903 LF、0 失败。另用 `snapshot` 逐项追踪原 28 文件，最大 947 LF。

| 路径 | `81ed9dc1d` | `c6b02a6fb` |
| --- | ---: | ---: |
| `apps/engine/src/boot.ts` | 956 | 443 |
| `packages/workbench/src/shell/shell.css` | 2785 | 23 |
| `plugins/automations/src/engine/plan-service.ts` | 1033 | 943 |
| `plugins/homecli/src/engine/index.ts` | 1176 | 758 |
| `plugins/homecli/src/engine/sessions.ts` | 1583 | 916 |
| `plugins/homecli/src/ui/HomecliModule.tsx` | 3019 | 530 |
| `plugins/homecli/src/ui/workbench-tools.css` | 1373 | 8 |
| `plugins/mail/src/engine/message-cache.ts` | 1345 | 889 |
| `plugins/mail/src/ui/MailModule.tsx` | 1804 | 32 |
| `plugins/mail/src/ui/mail.css` | 995 | 6 |
| `plugins/notes/src/engine/knowledge/recall.ts` | 1115 | 814 |
| `plugins/notes/src/ui/KnowledgeMemory.tsx` | 1389 | 796 |
| `plugins/notes/src/ui/NotesModule.tsx` | 1317 | 828 |
| `plugins/notes/src/ui/documents/DocumentSession.ts` | 1370 | 809 |
| `plugins/notes/src/ui/notes.css` | 2083 | 222 |
| `plugins/safe/src/ui/PersonalWorkspace.tsx` | 951 | 923 |
| `plugins/ssh/src/engine/capabilities.ts` | 1317 | 947 |
| `plugins/ssh/src/engine/index.ts` | 1254 | 524 |
| `plugins/ssh/src/engine/manager.ts` | 1848 | 901 |
| `plugins/ssh/src/ui/FilesPanel.tsx` | 1037 | 785 |
| `plugins/ssh/src/ui/SshModule.tsx` | 1359 | 670 |
| `plugins/ssh/src/ui/workbench.css` | 1112 | 6 |
| `plugins/tasks/src/engine/dispatch.ts` | 1649 | 823 |
| `plugins/tasks/src/engine/index.ts` | 1445 | 835 |
| `plugins/tasks/src/ui/TaskEditor.tsx` | 1200 | 912 |
| `plugins/tasks/src/ui/TasksModule.tsx` | 1268 | 912 |
| `plugins/tasks/src/ui/tasks.css` | 1271 | 20 |
| `plugins/versioning/src/engine/sync.ts` | 1025 | 888 |

## 2026-12-29 · 注册表边界和清单进程退出码

`c6b02a6fb`，Windows x64 独立桌面 D 盘。`q708-sizes` 在 `5a015cf68` 发现内置 UI 注册表 508 行、笔记资源树 504 行。显示规则统一写入路径见 [B07](../../2026-12-22-git-graph-and-vault-files/evidences/07-display-ignore.md)，树现为 491 行。注册表保留加载器字面量、连接、禁用和意图边界，共 446 行。`builtin-ui-module.ts` 的 61 行负责单个条目的元数据、组件加载和失败重试。`q719-sizes` 复核工作差异，`q720-sizes` 复核提交对象，均为 2058 文件、364903 个 LF，0 超限。独立复审分别核查生产拆分和测试调整，未发现新增阻断。

- `43da770f5` 加入独立工具插件。`q716-unit2/3` 与 `q717-red0/1` 首败，四处测试固定为 10，实际 11。现在交叉检查目录、清单、引擎、UI 身份、唯一性与默认值，并显式验证工具默认关闭、四项能力、模块归属和保活。未移除任何插件或放宽清单检查。
- `q717-unit3/0` 两个单例各连续加载 11 个真实渲染模块，均在 30 秒处超时。`q718-probe6/9` 临时逐项计时，诊断限时 90 秒，分别用时 28.84 秒、22.79 秒，工具 146 / 106 毫秒。诊断副本已退出验收，未计通过。正式用例共享各自文件的注册表，单插件 30 秒串行验证，整组无累计 30 秒断言。保留元数据阶段零导入、启用顺序、重复请求、命名导出、禁用重启和卸载断言。
- `95004cada` 加 `c6b02a6fb` 相应工作差异，主检出之间仅补文档。`node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`。`q717` 的 8 文件共 113 项，含引擎清单 75、内核默认值 1、生命周期 15、清单契约 2、自动化入口 3、意图边界 3、SSH 启动 4 和设置页 10。后续仅另改两个超时文件，`q719` 分别 12/12、11/11，单次累计测试区间 20.69、19.25 秒。已核对各适用文件哈希，非同提交全量。格式、lint 与工作台和内核类型通过。根测试类型 `q716-type0` 仅覆盖拆分时的 5 文件差异。
- `c6b02a6fb` 干净隔离树，单独在 `plugins/safe/huhu-plugin.json` 把 `commands` 从 `["safe.lock"]` 改为 `[]`。其余条目不动。`q720-manifest-negative` 运行 `node scripts/check-plugin-manifests.mjs`，退出 1，唯一诊断 `safe.commands: missing safe.lock`。反例 SHA-256 `52f57d0efe5375f42eb5244f609001ea192c88a878152c589639d506c36ffc29`。核对反例字节未变后还原原件 `80454f6f2107855064c97a4fdf3caa4326c5bea5d04247f6c01f6f278860bf3f`，确认工作树干净，`q720-real` 原命令退出 0，11 个插件 688 个能力无漂移。

## 2026-12-29 · 用本次主线推送的起点核对行数

上次全仓检查只覆盖 `c9c7952d4`。`6fc0730d2` 干净检出中运行 `p606-sizes`，复用 `scripts/check-source-size.mjs` 的 `audit`，读取 Git 对象，A11 不可变基线加上 `e39ebed98` 和 `a975fcf89`。共 2030 份文件、363747 个 LF。下表两项失败，其他文件通过。`p606-ver` 运行 `node scripts/sync-version.mjs --check`，各处仍为 `0.0.23`。未改检查脚本或版本。

| 原文件 | 首次行数 | 本次上限 | 复核行数 |
| --- | ---: | ---: | ---: |
| `packages/workbench-app/src/builtin-ui-registry.ts` | 503 | 500 | 499 |
| `plugins/notes/src/engine/knowledge/forget.ts` | 617 | 614 | 593 |

`f1bb10b0f`。注册表按依赖闭包的大小决定是否继续扫描。每轮只加入新成员，保留原注册顺序和请求生效的时机。插件页、卡片及设置仍按需加载。知识库清理记录直接扩展 `memory.cleanup.read` 的输出契约，去掉第二套操作、状态及字段定义。失败原因仍可选，提供时遵守公开契约的非空限制。用户原件、外部同步提示、失败重试和提交队列的规则不变。

`p611-sizes` 在干净的 Windows x64 独立验收树，基线仍为 `66549c7b0`，对照 `e39ebed98` 与 `bc18ff470`，口径 S 为 2030 份文件、363719 个 LF，违规为零。此轮直接取 Git 对象，工作区模式仍留到终验。

`bc18ff470` 加相应测试差异，在修改实现前后单文件运行 `packages/workbench-app/test/builtin-ui-lifecycle.test.tsx`，`u608-registry` 和 `u609-registry` 均为 15 过、0 败、0 跳。覆盖倒序注册、多路径依赖、停用重启后旧意图仍无效、无关意图不受影响。测试收集分别用时 220.08 和 11.16 秒，断言各用 69 和 40 毫秒。机器负载有变化，不据此推导性能提升。受影响的五个文件分三批完成格式和 lint，工作台、知识库项目分别通过 `tsc --noEmit`。清理回执的行为与超时见 [A19](19-flagship-notes-tasks-automations-polish-and-split.md)。

## 2026-12-29 · 文件树修正后的全仓检查

`c9c7952d414e9198f74b49ed0788e6fa7110d9e2`，Windows x64，独立桌面，干净检出。按下节 14 条命令及相同口径执行 final488、web-488 与 size488，逐项核对原始日志和提交，全部退出 0。回执合并 SHA-256 为 `5077966880e25e0c96e8e39e7f149fa21acf3fcca1c3cfc3923fe7b07ca9b91b`。4032/4032 自有类型根，10 个内置插件 684 项能力无漂移。口径 S 为 2029 文件、363472 LF。对照 `e39ebed98` 的 28 个文件最大 947 LF。行数和分片 28/28。本地解包与上游测试见 [A24](24-docs-skills-sync-and-final-acceptance.md)，Linux 专项保留。

## 2026-12-28 · 1a5d3b158 与主线的检查结果

Windows x64，`1a5d3b15809688267bd76427ba4b1091834a954d`。同一干净分离检出，独立桌面。依次执行 final481 的 knip、format-check、lint、typecheck、build、check-ok-css，web-481、size481 及 final481 的 evidence、plugin、version、ratchet、shards、prior。沿用下方对应命令，14 项退出码均为 0，逐项核验提交、清洁状态、日志哈希。按批次名升序拼接批次名、LF、原始 .gate.jsonl 后 SHA-256 为 `ea5a60f5c2ea9e1000039e93510c60132a5765f063160db7da610f448b24fb7b`。

- 类型检查覆盖自有根 4032/4032。552 个上游编辑器测试文件单列。编辑器工程检查 3/3。桌面构建产物 CSS 共 102 份，编辑器冲突核对通过。内置插件 10 个，能力 684 项无漂移。版本仍为 0.0.23。
- 以 `origin/main` 的 `e39ebed9837c907720598d0b2973623c03ff6b5c` 为 prior 复核原有 28 个文件，当前最大 947 LF。口径 S 覆盖 2029 个文件、363473 LF。行数与分片脚本 7/7、21/21。证据结构 57 份变更、730 对票据和报告。Windows 本地 ASAR 核验见 [A24](24-docs-skills-sync-and-final-acceptance.md)。Linux 服务端未验。

## 2026-12-28 · 工程配置测试的执行入口

`5aa8f86bc` 的全量单测在编辑器工程配置检查报 `No test suite found`。该文件使用 `node:test`，在编辑器 `typecheck` 里已经由 Node 运行。`u479-red-node` 对根测试脚本增加的断言先失败。`1a5d3b158` 将这一个文件列入根 `node --test --test-concurrency=1`，并在编辑器 Vitest 配置里精确排除该文件。保留原类型检查与根 Vitest 阶段。

Windows 独立桌面，提交前 `4ac8c37ce` 加对应差异。`u479-node` 直跑 `scripts/typecheck-supplemental.test.mjs` 与 `packages/editor/build/typecheck-projects.test.mjs` 共 8/8，包括原 3 个编辑器检查。`u479-list` 列出编辑器 59 个 Vitest 文件，工程检查无重复。最终套件见 [A24](24-docs-skills-sync-and-final-acceptance.md)。

## 2026-12-28 · 全仓类型与同版构建复验

Windows x64，`5aa8f86bc7176844bf2e6f22fab50ea9b785da9f`，干净的同一分离检出。按上一节同名命令重跑 final474 全部 12 项及 web-474、size474。14 项均在独立桌面串行完成，退出码 0。按批次名升序依次拼接「批次名、LF、原始 .gate.jsonl」后 SHA-256 为 `46df252202ae8d41eab4f7b6a582e3471e947010fc8c14fdb0e91c6af7ef964e`。

- `pnpm typecheck` 于 21:20:36 退出，两个工作区阶段的并发数均为 1。3 个上游声明项目、根测试工程、10 个插件各自的 engine 与 UI 配置、26 个工作区项目已走完。覆盖 4032/4032 份自维护源码与测试，编辑器类型工程核查 3/3。单独列出的 552 份上游测试不算直接类型覆盖。标准输出 SHA-256 `504fa292c9faaf74fd5643695849b0fc42e4f0b5ba193c8993bcf20f63b30589`。
- lint、格式检查 3515 个文件、knip 均通过。knip 留有 magick 的配置建议。桌面和独立 Web 已构建，build-info 提交与检出一致。检查遍历 102 份桌面 CSS，其中 6 份命中编辑器来源层并列印结果，A/B/C 冲突均为 0。构建有大于 500 kB 的分块警告。实取首屏预算另见 A14。
- 对照本地前一提交及 `origin/main` 的 `e39ebed98`，2029 份、363471 LF，旧 28 份路径均未超限，最大 947 LF。7 项行数夹具和 21 项分片契约通过。插件 10 个、能力 684 项，清单无偏离。证据结构 57 份变更、730 对票与报告通过。版本仍为 0.0.23。
- 本次仅签收原票的全仓类型项。实包检查、Linux 服务端正反例和同版套件另记。

## 2026-12-28 · 首轮候选的三个失败与修订

Windows x64 独立桌面，干净分离检出 `9fc7b64a867270d783b19378dc637a8df1112dc0`。本表与 A24 的同名批次在 `temp/skills-hub/dev/2026-12-26-delivery-0948/`，逐一回查命令、首尾提交、退出码、末尾清洁状态与日志摘要。含首败，不合并成通过。

| 批次 | 结论 | 依据 |
| --- | --- | --- |
| final472-typecheck | 失败 | `pnpm typecheck` 退出 1。4032/4032 个自维护 TS 文件纳入，552 个上游测试单列。根配置及 20 份插件引擎与 UI 补充配置编译后，版本插件的测试导航缺 `currentTarget`，`versioning-entry.test.tsx:84` 报 TS2741，未跑到后续包 |
| final472-format-check | 失败 | `pnpm format:check` 检查 3515 文件。示例库与任务引用两份测试格式不符 |
| final472-knip | 失败 | 笔记源码入口经 `editorSurface.load()` 使用，SSH 代理策略在 contracts 已有定义，插件里重复导出 |
| final472-lint、build、check-ok-css，web-472 | 通过 | 全仓 lint 含 91 个规则样例、256 份 CSS。桌面及 Web 均构建，桌面编辑器三类冲突 0 |
| size472、final472-prior | 通过 | S 口径 2029 文件、363471 LF。另以 `e39ebed9837c907720598d0b2973623c03ff6b5c` 调用 `selectBase` 与 `audit` 模拟推送比较，原基点 28 个文件逐一回查，当前最大 947 LF |
| final472-evidence、plugin、version | 通过 | 57 份变更、730 对报告，10 插件 684 项能力无漂移，版本 0.0.23 一致 |
| final472-ratchet、shards | 通过 | 脚本 `check-source-size.test.mjs` 7/7。`e2e-shards` 和 `check-ordinary-e2e-workflow` 21/21 |

`5aa8f86bc` 按已接纳的版本模块位置补齐测试宿主，保留按需模块、共享并发请求和源码预载，显式从导入结果取得两个入口。去掉 SSH 插件内没有调用方的代理策略转发，保留内核与契约定义。另格式化原报错的两份测试。未更改检查范围、例外与门槛。

`9fc7b64a8` 叠加上述五文件，u474 定向格式、lint 通过。`node node_modules/vitest/vitest.mjs run <单文件> --maxWorkers=1` 逐项执行版本入口 8、笔记写入就绪 40、SSH 代理 36、保存示例库 3、任务引用 6，共 93 通过，0 失败、0 跳过。干净检出 `5aa8f86bc` 的 final474-knip、format-check、lint 均退出 0。未用定向结果代替完整类型与后续套件。

## 2026-12-28 · 从命令行核对正常与违规输入

`d912d701b`。Windows x64，独立桌面，`4d18fef49` 加测试增量，逐文件 `node --test --test-concurrency=1 scripts/<文件>`。按进程退出码、输出及目标错误核对，0 失败、0 超时，Node 报告 0 跳过。

| 批次 | 文件 | 通过 | 覆盖 |
| --- | --- | ---: | --- |
| u444-classes | check-css-layers.test.mjs | 19 | 非法前缀、未定义的 JSX、组合类和 classList、错误豁免、跨包私有类、重复集中到 shared.css |
| u444-size | check-source-size.test.mjs | 7 | 650/651、950/951 边界、未提交变化、证据不符与日志误入 |
| u444-pack | renderer-projection.test.mjs | 24 | 真实 ASAR、同长度资源篡改、发行目录内嵌技能与辅助文件被改 |
| u444-okcss | check-ok-class-collisions.test.mjs | 24 | 编辑器与宿主类名冲突及允许范围 |

u444-plugin 的 `node node_modules/vitest/vitest.mjs run apps/engine/test/plugin-manifests.test.mjs --maxWorkers=1` 通过 75/75。行数反例用临时 Git 库只读引用真实 A11 基点 `66549c7b0`，需要检出完整历史。发行夹具的 Linux 服务端压缩包分支有平台条件，在 Windows 未执行。表中计数不能证明该分支、完整候选正向构建或全仓类型已通过。

## 2026-12-28 · 编辑器可选作用域与检查范围

`956a54915` 加反馈修改，Windows x64 独立桌面。u436-type-host 直接对 `packages/editor/tsconfig.host.json` 跑 `tsc --noEmit`，退出 2。678 条错误中 677 条来自 vendor，另 1 条是 `OkRoot.tsx` 向可选属性显式传 undefined。保留该诊断记录。项目约定的 `node packages/editor/build/check-host-types.mjs`、vendor 类型与根测试类型检查均通过。

`da6de7331` 仅在未提供评论作用域时省略可选属性，作用域取值和缺省行为未变。`1b6138f57` 加修改，u437-editor-type 执行 `pnpm --filter @huhu/editor run typecheck`，3 项检查范围用例和正式类型脚本通过。无配置或允许列表变更。未将上述直接运行的全量上游诊断计为通过。`0900efb90` 对应的笔记、根测试类型验证另见 A19。

## 2026-12-28 · 将限长读取与写事务分开

`968f890f4`，Windows x64，独立桌面。`read-file.ts` 61 LF，负责绑定预检与文件描述符，读取后再检查路径和只读根。`write.ts` 降至 602 LF，原限额为 604。保留原调用接口、完整摘要及版本计算。

1. 主检出 `ba4296ead` 加拆分差异，u428 逐文件 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`，ordinary-read-path 7、knowledge-document-policy 10、knowledge-publication 9、paths 5、watch-receipts-perf 9、storage-recovery-matrix 36。76 过，无失败、跳过或超时。
2. u428-type-vault 首次退出 2，TS2394。推断出的返回类型与无摘要的重载不匹配。实现签名明确了可选的 sha256，运行逻辑未改。格式、静态检查与三个包的类型检查复验通过。
3. 干净检出 `968f890f4`，size429 `pnpm check:source-size` 通过，2018 文件、362820 LF。type-vault-429、type-kernel-429、type-plugin-notes-429 分别执行单包 typecheck，均通过。仍须对同一候选全仓验证。

## 2026-12-28 · 读取改动触及文件规模门禁

Windows x64，干净检出 `3cd5ddc0f`。size427 执行 `pnpm check:source-size` 退出 1。S 口径 2017 个文件，362810 LF。唯一超限为 `packages/vault/src/write.ts` 的 653 LF，比该文件限额 604 多 49 行。修正方向为按职责拆出文件内容与句柄校验，保留写事务和现有限额。

## 2026-12-28 · 样式归属与工作台类型

`b8359cfe2`，Windows x64 独立桌面。desk-412、web-412、size412、okcss-412、type412-tests 和 type-workbench-app-412 均退出 0，前后工作区一致。未覆盖全仓及后续 SSH 测试改动。

## 2026-12-28 · 普通读取与滑尺的类型覆盖

`5922b0981`，Windows x64 独立桌面。desk-404、web-404、okcss-404、size404 及 type404-tests、type-ui-404、type-kernel-404、type-vault-404、type-plugin-notes-404 全部退出 0。v-ordinary-404 复验普通路径 5/5。未据此签整仓验收。

## 2026-12-28 · 原规模门槛复验

Windows 独立桌面 `85716cffd`。`025bfa988` 去除重复声明后，size400 执行 `pnpm check:source-size` 通过，未放宽原限额。type400-tests 测试项目、type-kernel-400 与 type-workbench-app-400 类型通过。desk-400 的 `pnpm build`、web-400 的 Web 构建与 okcss-400 的 `pnpm check:ok-css` 通过。w400-route 对两端入口样式与字体取证 1/1。此处记录命令成功，预算仍须分路径核对。整仓终验另计。

## 2026-12-28 · 切库组件与规模约束

Windows x64 `cffaf924d`，type-workbench-app-395、type-workbench-395、type-desktop-395 和 type395-tests 四个类型检查通过，两个宿主构建成功。size395 失败，`packages/workbench-app/src/workbench.tsx` 465 LF，高于前版 462。`025bfa988` 的 DesktopViews 从实际注入对象推导，去掉重复的 SSH 窗口和切库声明。未调整规模基准。主检出上该差异的 u396-format、u396-lint、u396-windows 桌面启动 4/4 通过。仍需干净检出重验规模、类型及双端投影。

## 2026-12-28 · 暂存与监听复测的构建身份

干净提交 `639cf5c36`。Windows x64 独立桌面依次执行 `pnpm build`、Web 包 build、`pnpm check:source-size`、Vault 包 typecheck 和 `pnpm exec tsc --noEmit -p tsconfig.json`，均通过。size391 统计 2010 个文件、362644 LF。桌面三类 CSS 冲突为 0，仍有大块提示。v-cli-391 运行 `pnpm exec vitest run apps/cli/test/cli.test.ts --maxWorkers=1`，18/18。未用包类型代替全仓。

## 2026-12-28 · 投影、样式、源码规模与清单夹具

Windows 独立桌面，干净提交 `f6a692e08`。type-versioning-388 的 plugin-versioning 包类型检查、type388-tests 的 `pnpm exec tsc --noEmit -p tsconfig.json`、size388 的 `pnpm check:source-size` 均通过，2010 个文件共 362615 LF。桌面与 Web 构建、真实 Windows 解包目录的检查见 [A14](14-single-graph-dual-entry-and-lazy-chunks.md)。

- v-asar-fixtures-390、v-size-fixtures-390、v-css-fixtures-390 按文件使用 `node --test`。scripts 下的 renderer-projection.test.mjs 22/22，check-source-size.test.mjs 5/5，check-ok-class-collisions.test.mjs 24/24，均无跳过。
- v-plugin-fixtures-390 将 Vitest 文件交给 Node 测试运行器，启动时缺少 Vitest 内部状态，退出 1，产品断言未运行。v-plugin-fixtures-391 在同一提交执行 `pnpm exec vitest run apps/engine/test/plugin-manifests.test.mjs --maxWorkers=1`，75/75，无跳过。
- v-plugin-390、v-css-390 直接由 Node 执行 scripts/check-plugin-manifests.mjs 和 scripts/check-css-classes.mjs，分别为 10 个内置插件、684 个能力无漂移和 1742 类、13 项登记例外。两个脚本均通过。

本地 gate 日志的 command 字段对直接执行 Node 的任务也带有 pnpm 前缀。上述直接调用以实际启动参数及日志为准。全仓类型、静态门禁和固定候选仍待终验。

## 2026-12-28 · 桌面恢复与 CLI 依赖

Windows 独立桌面干净检出 `28c4c815c1626c9a3c31efcd86f6c43e90484985`。size383 的 `pnpm check:source-size` 通过，2010 个文件共 362606 LF。按 workbench-app、plugin-ssh、cli 顺序逐包执行 `pnpm --filter @huhu/<包> run typecheck`，再执行 `pnpm exec tsc --noEmit -p tsconfig.json`，均退出 0。desk-383 执行 `pnpm build`，web-383 和 build-cli-383 各自执行包内 build，okcss-383 单独执行 `pnpm check:ok-css`，全部通过，冲突三类均为 0。未在开发阶段重复跑全仓类型检查。

## 2026-12-28 · 授权会话和召回类型

Windows 独立桌面，两次干净检出。按包依次执行 pnpm --filter 对应包 run typecheck，根项目使用 `pnpm exec tsc --noEmit -p tsconfig.json`。

- `77e05923d` 的 type376 中 vault、plugin-mail、plugin-tasks、kernel 和根测试项目均通过。plugin-notes 的召回用例在三处把可能不存在的保存引用直接传入请求，报 TS2322。size376 执行 `pnpm check:source-size` 报 oauth-sessions.ts 636 LF 超出原上限 628。
- `7428cbae0` 参照消息缓存的描述符模块拆出 OAuth 描述符。引擎仍从同一处注册，u377 的取消与 Web 回调 4/4，授权目录 1/1。召回用例在读取前检查实际保存引用，`47780cfab` 对应 u378-owner 1/1。两组定向用例在 77e05923d 加相应差异运行。
- 干净检出 `47780cfab2f4deb5ee9f1ad7f4d18f8abe357372` 的 size379 按原门槛通过，2009 个文件、362543 LF。type379 的 plugin-mail、plugin-notes 均通过。当前只覆盖此次受影响的项目。

## 2026-12-28 · 回查命中位置的 Windows 复验

干净检出 `a81263c060887cfedef3b13bac8c912b24f9d395`，独立桌面串行复验。下列三项退出码均为 0。原始失败及作业见下节。未推送、未重新运行 CI，跨系统结论待最终主线工作流。

- v359-vendor 执行 `pnpm --filter @huhu/editor exec vitest run -c vitest.vendor.config.ts src/vendor/open-knowledge/app/src/editor/extensions/CodeBlockView.dom.test.tsx --maxWorkers=1`，13/13 通过，无跳过。
- v359-lint 执行 `pnpm exec oxlint -c oxlint.json`，逐一传入原报错的 5 个文件，0 报错。包含 useNotesSecondaryViews、workbench-motion、transfer-center-progress、host-sidebar 和 storage-behavior。
- v359-evidence 执行 `node scripts/check-development-evidence.mjs`，57 个 Change、730 对原票与报告通过。

## 2026-12-28 · 回查 main 原始首败

[main 的 CI](https://github.com/NAMEWTA/huhu/actions/runs/51878149489) 对应 e39ebed98。只读回查作业，无手动重跑。另有旧整合提交的 CI 594，二者分列。

- [编辑器供应商测试](https://github.com/NAMEWTA/huhu/actions/runs/51878149489/job/160390926237) 的 CodeBlockView.dom.test.tsx 在 HTML 预览编辑弹窗读取 editor.view.dom 时失败。9176 通过、1 失败、2 跳过。整合提交 f99ded285 已为模拟编辑器补入真实 DOM 节点，等待按需编辑器出现后检查 HTML 语言。
- [Windows](https://github.com/NAMEWTA/huhu/actions/runs/51878149489/job/160390926700) 和 [macOS](https://github.com/NAMEWTA/huhu/actions/runs/51878149489/job/160390926539) 在 pnpm lint 报 5 处。Windows 依次记录 useNotesSecondaryViews 未用导入、工作台动效可选链、传输进度展开、主机侧栏非空断言和存储行为 finally。
- [Ubuntu](https://github.com/NAMEWTA/huhu/actions/runs/51878149489/job/160390926671) 的 check-development-evidence 报旧交接路径。整合线已删除原件和失效引用。

## 2026-12-28 · 构建行数回归

干净检出 `fdfb38cae`，桌面、引擎与资料库逐包 typecheck 通过。pnpm check:source-size 首败为 vault-index.ts 506 行，冻结上限 500。`0bd051b9b` 把本地同步片段交给已有 IndexBuildRows，在让出后取消不会再开空事务。初建和重建测试 14/14，资料库 typecheck 通过，按原命令复验 S 口径 2008 个文件、362477 LF，vault-index.ts 500 行。未变更门槛。

## 2026-12-28 · 类型分组和原 28 个文件

Windows 干净分离检出 `989f9aac9`。依次运行 pnpm --filter 对 vault、engine、workbench、plugin-notes 做 typecheck，并执行根测试的 pnpm exec tsc --noEmit -p tsconfig.json，均通过。editor 首轮出现 111 条诊断，其中 TS2307 有 63 条，TS5097 有 26 条。rich-file-session.test.tsx 导入真实组件，却进入缺少宿主别名的普通项目。分组测试原行为 2 过 1 败，命中 vendor source without aliases。修正 `d06e73112` 同步调整普通项目排除与严格宿主项目包含，严格选项不变。分组测试 3/3。`b5b0397ed` 重跑 pnpm --filter @huhu/editor run typecheck 通过，包含两份 tsc 项目和宿主检查。

同轮工作台 typecheck 发现新用例 TS2550。测试环境能运行 Promise.withResolvers，当前目标无此声明。`aadc16aa4` 沿用同文件延迟响应方式，未扩大 lib。定向 Vitest 26/26，工作台 typecheck 重跑通过。以上均未覆盖全仓类型门禁。

同机 `aadc16aa4f01d59bce7e759c5895b05a74c0ee19` 执行 pnpm check:source-size，S 口径 2007 个文件，362422 LF。另在本地调用 scripts/check-source-size.mjs 的 snapshot 与 compareSizes，按推送前的 origin/main `e39ebed9837c907720598d0b2973623c03ff6b5c`（1678 文件）比较，通过，未触发 Actions。当前最大 `plugins/ssh/src/engine/capabilities.ts` 为 947 LF。表中依次对应 `81ed9dc1d`（1237 文件，246531 LF）、120 列基点 `66549c7b007c241462b3145a461a84605f4911d0`（1273 文件，另按该点统计有 47 个超过 950 LF）、本次检出。原始 28 个超限路径逐项核对，职责和功能测试另见各票。

| 文件 | 原始 LF | 120 列 LF | 当前 LF |
| --- | ---: | ---: | ---: |
| `apps/engine/src/boot.ts` | 956 | 439 | 443 |
| `packages/workbench/src/shell/shell.css` | 2785 | 2795 | 23 |
| `plugins/automations/src/engine/plan-service.ts` | 1033 | 1331 | 946 |
| `plugins/homecli/src/engine/index.ts` | 1176 | 1641 | 758 |
| `plugins/homecli/src/engine/sessions.ts` | 1583 | 2066 | 916 |
| `plugins/homecli/src/ui/HomecliModule.tsx` | 3019 | 4259 | 530 |
| `plugins/homecli/src/ui/workbench-tools.css` | 1373 | 1383 | 8 |
| `plugins/mail/src/engine/message-cache.ts` | 1345 | 1853 | 889 |
| `plugins/mail/src/ui/MailModule.tsx` | 1804 | 2226 | 32 |
| `plugins/mail/src/ui/mail.css` | 995 | 998 | 6 |
| `plugins/notes/src/engine/knowledge/recall.ts` | 1115 | 1484 | 814 |
| `plugins/notes/src/ui/KnowledgeMemory.tsx` | 1389 | 1754 | 796 |
| `plugins/notes/src/ui/NotesModule.tsx` | 1317 | 1609 | 837 |
| `plugins/notes/src/ui/documents/DocumentSession.ts` | 1370 | 1515 | 809 |
| `plugins/notes/src/ui/notes.css` | 2083 | 2105 | 222 |
| `plugins/safe/src/ui/PersonalWorkspace.tsx` | 951 | 1185 | 923 |
| `plugins/ssh/src/engine/capabilities.ts` | 1317 | 1469 | 947 |
| `plugins/ssh/src/engine/index.ts` | 1254 | 1700 | 524 |
| `plugins/ssh/src/engine/manager.ts` | 1848 | 2342 | 901 |
| `plugins/ssh/src/ui/FilesPanel.tsx` | 1037 | 1336 | 785 |
| `plugins/ssh/src/ui/SshModule.tsx` | 1359 | 1655 | 670 |
| `plugins/ssh/src/ui/workbench.css` | 1112 | 1112 | 6 |
| `plugins/tasks/src/engine/dispatch.ts` | 1649 | 2291 | 823 |
| `plugins/tasks/src/engine/index.ts` | 1445 | 1713 | 835 |
| `plugins/tasks/src/ui/TaskEditor.tsx` | 1200 | 1836 | 912 |
| `plugins/tasks/src/ui/TasksModule.tsx` | 1268 | 1667 | 912 |
| `plugins/tasks/src/ui/tasks.css` | 1271 | 1276 | 20 |
| `plugins/versioning/src/engine/sync.ts` | 1025 | 1384 | 888 |

## 2026-12-28 · 仓库清单参数类型

Windows 独立桌面，干净检出 `c5a898458`。源码规模 S 覆盖 2007 文件，contracts、workbench、plugin-notes 三个类型项目通过。根项目 `pnpm exec tsc --noEmit -p tsconfig.json` 退出 2，唯一诊断为 scripts/repository-files.mjs 第 4 行 TS7006。核对脚本及测试调用方均传入字符串目录，`d8fa61d70` 按实际调用补 JSDoc，未变更 Git 列举、未跟踪文件开关或最大缓冲区。node --test --test-concurrency=1 scripts/check-type-project-coverage.test.mjs 11/11，含超出 1 MiB 的路径集。证据结构 57 份 Change、730 对票据和报告通过。干净检出 `d8fa61d70` 按原命令重跑根类型项目通过。另测 2007 个源码文件的行数和 plugin-notes 类型检查通过。尚未执行 A24 的完整类型门禁。

## 2026-12-28 · 原行数门槛复测

`5b25e07e1` 的 plugin-notes、editor 和 kernel 类型检查、桌面与 Web 构建通过。运行 pnpm check:source-size，forget.ts 达 621 行，超出冻结上限 614。未变更基线或阈值。`ea742a711` 使冲突保稿、已发布页面及两份草稿复用同一个完整生成区替换函数。forget.ts 为 613 行。按同一命令复测 2005 个文件通过。独立桌面运行 note-document-write-readiness 36/36、knowledge-wiki.engine 精确遗忘与备份回读 1/1，随后 plugin-notes 类型检查通过。

## 2026-12-28 · 历史用例最新结果

同一历史清单按文件和完整标题逐例取最近一次实际执行结果。Windows 独立桌面单 worker，覆盖 126/126，通过 126，未跑、缺失和仍失败均 0。末项 M09a 在 `5185096e6` 仍拒读，修复与回归见 [A06](06-notes-inline-find-plaintext-and-editor-fixes.md)。`82be8685b` 真实桌面合成库完整流程 1/1，文件为 tests/e2e/knowledge/wiki-first-build.spec.ts。不同提交的定向回归只用于排除已知失败，不抵扣统一产品提交上的全量套件。

## 2026-12-28 · 历史失败复测和新增断言

Windows 独立桌面，干净分离检出，Playwright 单 worker。按历史文件和标题取最近结果，`f1f3213a4` 125/126，只有 UX03 H5 抽屉仍失败。Wiki 保稿至冲突提示、文件菜单取消后再选择附件、计划时区和 mo11 分别通过。版本间回归及新断言单独登记。

`8109f5184ec0925b33e0de49cd2fc1d9b2c6f35c` 的 UX03 真实轻点、左缘返回、取消拖动、再次拖动和焦点归还连续 3/3 通过。M09a 增加明确保留我的修改、保存和重新读取。虽然磁盘出现人工稿，后续 notes.read 拒读，错误为 NOT_FOUND。故当前 125/126，M09a 待修复。两端构建、`pnpm check:source-size` 和 plugin-notes、vault 分包类型检查通过。以上不替代最终同版全集。

## 2026-12-28 · 剩余 13 项与模块类型检查

Windows 独立桌面，干净检出 `bc65aa2a9`，Playwright 使用 1 worker。历史 126 项按原文件和标题取最近一次结果，共 121 通过、4 失败、1 超时。本轮定向重跑 13 项，8 通过。保留原始失败项，完整套件仍待同候选串行验收。

- 通过提前派遣、切库密度、手机主从与终端控制条、窄屏改期、T3 和 P7 命中、P01 月年选择、B11 撤权后旧确认拒写。A17 窄屏卡片目录与 U01 十二标签另通过 2 项。
- M09a 重新编译后草稿丢失。T4.1 已通过最早派遣日期的写入和清除，后继步骤仍等待已移除的时区字面量，清理超时。附件选择器取消后，上一菜单隐藏但仍未完成退出，第二次调用未命中。
- UX03 取消拖动后轻点任务无点击。动效 mo11 在 small-web 预热切回知识库时，已返回目录的图片详情再次遮住工作台。保留预算及预热，均须重新执行。
- 同一检出串行运行 `pnpm check:source-size`，及 `pnpm --filter @huhu/<包> run typecheck`，editor、workbench、ui、plugin-tasks、plugin-versioning、plugin-notes 均成功。没有据此签收全仓类型、lint、合规或 CI。

## 2026-12-28 00:21 · 历史待修 45 项复验

Windows 独立桌面 `90ea9fad0037da447b07300ece2ac33695afd905`，串行单 worker 执行原有 45 项失败场景及相邻验证。旧清单按同文件和标题保留最近一次结果，126 项现为 113 通过、11 失败、2 超时。另有 T4.1 所在 worker 退出超时，不能按通过处理。保留旧首败。分组结果如下。

| 范围 | 通过 | 失败 | 超时 |
| --- | ---: | ---: | ---: |
| 编辑器预览、外壳、保存与档案 | 15 | 0 | 0 |
| 知识库、任务、验收入口 | 15 | 2 | 0 |
| 授权、时间、密度及交互 | 5 | 1 | 2 |
| 导航和共享控件 | 3 | 5 | 0 |
| 真实终端、Web、动效 | 2 | 3 | 0 |

表为这几组完整定向抽样，包含相邻用例，不对 126 项总数重复加计。另跑双表与任务移动 2/2，A17 失败、知识面板 CSS 恢复通过，入口采集和皮肤通过。两项构建 CSS 用例首次未传 HUHU_U0_DESKTOP_APP 跳过，补传同一检出的桌面路径后 2/2。源码检查 2002 文件、361869 LF，编辑器、工作台、UI、任务、版本、笔记六包类型检查通过。

余项涉及 M09a 构建终态、派遣拒绝提示、切库按钮振荡、日期分段输入和 B11 撤权、改期后筛选名称、两项 T3 控件、H5 左缘返回、窄屏模式选择器、手机 SSH 粘贴、Web 文件选择和动效导航。以 `bc65aa2a9` 接续同组回归。

## 2026-12-27 23:29 · 历史清单首次覆盖完毕

`db68a3d85` 在 Windows 独立桌面分四组、每组 10 项、单 worker 补测了最后四十项。各组分别通过 2、3、0、2 项，未过 8、7、10、8 项。保留任务窗口退出超时、附件选择器超时及未归入单例的清理错误。按文件和标题去重后，126 项在历次本地定向中的最近结果为 81 通过、40 失败、5 超时，零未跑。后续按同一场景复核，仍需同候选的完整门禁。长文场景 5,000 行，80 次输入，按键到编辑区更新 p95 10.2 ms，最大 15.4 ms。此项不覆盖冷启动或全工作台 INP。

## 2026-12-27 · Windows 本机分组复查

`87247535e` 编辑器类型检查首败。新增属性测试放在外部测试项目时错误引入宿主路径别名，`46656d793` 将测试放到对应的编辑器源码测试目录，未调整检查项。`99df00d27` 编辑器类型检查通过，SSH 监控 1/1、速记和纯键盘建单 2/2。历史命名场景在 `87247535e` 的 shell 组 9/15，在 `99df00d27` 的编辑器组 5/19。按同一场景最近一次本机结论计为 68 通过、18 失败和 40 未跑，不能据此签收 CI。

## 2026-12-27 · Windows 历史失败逐项复验

以历史任务 52065697709、52098040503 和 52108027008 的 Windows 旧失败为范围，保留已单独复核的前 6 项，余下 126 个原用例按文件路径和标题去重。到 `fd68e1c6c` 覆盖其中 40 个，最近一次本地结果为 31 通过、9 失败或超时，另 86 个未跑。H12.1 按同一备份恢复场景对齐改名后的新标题。旧解锁口令已按用户要求改为资料库内的密码，主机指纹仍须逐跳核验。不同提交的定向结果仅作排查，未抵扣同一提交的全量验证。开发证据检查 57 项 Change、730 对票据与报告。

在 `87247535e` 上桌面和 Web 构建通过，源码规模检查 1993 文件、361280 LF。独立桌面 C04 2/2、SSH 5/6、HomeCLI 和 P7 共 5/5、S3 工具栏 15/15。合计 27 通过、1 失败、0 跳过，包含原失败集外的保护场景。按上述旧例的最近一次本机结论计，51 通过、1 失败、74 未复跑。不同构建的本机覆盖不能证明 CI 已转绿。

## 2026-12-27 · 大清单与历史 Windows 分片

[外部提交的 CI 594](https://github.com/NAMEWTA/huhu/actions/runs/52108027008) 在 `1682974eb` 的开发证据校验读 Git 清单时出现 ENOBUFS。原同步读取上限不足 1 MiB 以上的文件清单。`a11282d6a` 统一五处 Git 文件读取，按 NUL 分隔，设 32 MiB 上限。真实 10001 条路径回归、项目覆盖与补充编译检查合计 16/16，分片校验 21/21。开发证据覆盖 57 个 Change 与 730 对票和报告，样式归属、类名与供应商交接 8 项检查通过。

干净检出 `68b364e8df6a4809ffb547b00bf06f87a89b08b9` 在 Windows 依次运行 `pnpm --filter @huhu/<包名> run typecheck`，contracts、kernel、plugin-homecli、workbench、workbench-app、engine、cli 和 editor 均退出 0。`pnpm check:source-size` 通过，1992 文件、361164 LF。未据此签全仓类型及规模终验。

[前一轮](https://github.com/NAMEWTA/huhu/actions/runs/52065697709) 与[后一轮](https://github.com/NAMEWTA/huhu/actions/runs/52098040503) Windows 首败 95 和 98 项，交集 66。127 项中先前已单独复验 6 项。CI 594 的 Windows 2、3、4 分片各 39、24、33 项，合并余下 121 项增加 5 项。新增的启动页导览、3 个 MDX、粗指针均在上述干净检出复验通过。其余按原路径和用例标题复验，记录见[总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。未以本机定向核验替代 CI 或完整套件。

原票：[同名任务](../tasks/23-repo-gates-ts-coverage-and-ci-sharding.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：根/各项目TS覆盖,全仓只降ratchet,ASAR/extraResources和CI4分片、三台+server。
- 当前具体收口：f542 #483 与 #484 的实际 lint、typecheck、format、Desktop build、Web build 均 exit1，原#483 17个真实宿主 case 全未运行；52项 Node manifest scoped pass 非三平台合格或本票签收。全仓证据结构还存在61个实际路径违例和24个同名报告缺口；三平台/服务端/行数ratchet/正反门禁/四分片/asar发版接入均待原验收。

## 实际来源与分支边界
- 实际本机 remote-tracking fix/a23-joint-quality-diagnostics-20261225 → [7284db6c08ec0749913eb593866a6e375a9c66a2](https://github.com/NAMEWTA/huhu/commit/7284db6c08ec0749913eb593866a6e375a9c66a2)；tree 66db121fbb008b965f370760640ccd7fd95ae4d8；Git原始父链顺序 f542d45abaeb841534f616477c29c57863d7afee；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [7284db6c08ec](https://github.com/NAMEWTA/huhu/commit/7284db6c08ec0749913eb593866a6e375a9c66a2) 的普通测试登记：apps/engine/test/watch-index-health.test.ts, packages/vault/test/search-source-key.test.ts, packages/vault/test/wiki-links-fast-path.test.ts, packages/workbench/test/dashboard-draft.test.tsx, tests/e2e/workflows/a15-mono-glyphs.spec.ts, tests/e2e/workflows/a15-theme-controls.spec.ts, tests/e2e/workflows/t3-ui-02-appearance.spec.ts；登记不代表执行。
  - 叶/直接前置提交 [f542d45abaeb](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee) 的普通测试登记：plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。
- 实际本机 remote-tracking fix/a23-packaged-acceptance-manifest-20261225 → [e75a318f0ba9ee8cc71441d28d615fdc81ea2c6d](https://github.com/NAMEWTA/huhu/commit/e75a318f0ba9ee8cc71441d28d615fdc81ea2c6d)；tree 7281d8ff182c5685cb4b1834a4f2b863219814f1；Git原始父链顺序 0ddb591138c1c71282d83b8460e09a39d6634c1c；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [0ddb591138c1](https://github.com/NAMEWTA/huhu/commit/0ddb591138c1c71282d83b8460e09a39d6634c1c) 的普通测试登记：scripts/check-candidate-report.test.mjs；登记不代表执行。
- 实际本机 remote-tracking fix/a23-verify-dashboard-inventory-20261225 → [7b6d161960d47f625d3a4807e2029cdbebc6727b](https://github.com/NAMEWTA/huhu/commit/7b6d161960d47f625d3a4807e2029cdbebc6727b)；tree 01c0b5a4e8c15ae616e28921037d6e9c9b6eafff；Git原始父链顺序 d1d50a0cfd398f3d6edada689642ab3e1f237297；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [d1d50a0cfd39](https://github.com/NAMEWTA/huhu/commit/d1d50a0cfd398f3d6edada689642ab3e1f237297) 的普通测试登记：scripts/check-candidate-report-dashboard.test.mjs；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - lint：failed；exit=1（仅此阶段）。
  - typecheck：failed；exit=1（仅此阶段）。
  - format：failed；exit=1（仅此阶段）。
  - node-report-manifest：passed；tests=26，pass=26，fail=0，cancelled=0，skipped=0，todo=0；scripts/check-candidate-report.test.mjs（源码 SHA256 1486b0c98006c41e88d602677dc92dadf94da9da68fa5d38c6a6275b7637fdb7）。
  - node-dashboard-manifest：passed；tests=26，pass=26，fail=0，cancelled=0，skipped=0，todo=0；scripts/check-candidate-report-dashboard.test.mjs（源码 SHA256 975f5bfe18c8bdd77a0579d2f993ce0c5b4c166f89ea58caccc433571505fe18）。
  - product-build：failed；exit=1（仅此阶段）。
  - web-build：failed；exit=1（仅此阶段）。

## A23 实际结构门与误报核查
- 冻结 Git tree 逐路径应用原 scripts/check-development-evidence.mjs 谓词，实际61个违例（编排Change单数 evidence/ 58、其它raw 3），合计2,138,675 B。每件 immutable f542 commit/path/blob/size/sha256已逐字节登记，24/24索引官方CI原件摘要匹配；27处内部链接已有历史地址替换候选。独立2026-12-25 Change的30个 tracked 路径0命中，禁止动。清理须先保全历史可达。
- 两原Change在独立目录用实际任务/报告字节调用仓库原 check-evidence --all：A24票已有15历史报告/缺9，B15票已有0/缺15，两者 exit1。此轮24同名候选仅结构填实，不将文件存在算整票。
- #483 实际51阶段、145 intended Vitest/52 Node/17真实宿主case，五质量失败、三scope红、16浏览器阶段对应17case未跑；39票/51阶段官方源、计数、真票标签净化索引无误报不一致，8个 synthetic 造假控制均拒绝。0/39本批终签。
- [同源 #484](https://github.com/NAMEWTA/huhu/actions/runs/51721646134) 五质量再次 exit1；TypeScript实际 TS2339 packages/contracts/src/git-history/read.ts:298:15；两build只定位到生命周期包装，未获得第一产品错误。原件 SHA256 638866035cac7fa6332aa06bb0bb2ff0dbfeca26eb8f13beb1e838a8bdb295c3。下一5ebc独立全量与增强净化诊断待真实官方回执。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：pnpm typecheck、lint、format:check、knip、build、check:ok-css；scripts/check-plugin-manifests.mjs、check-asar-contents.mjs；适用精确安装包。
- 原后续缺口（历史记录，不替代已知新事实）：大文件拆解后收紧；最终未授权提前发行；普通 CI 及真实三平台产品+Linux server。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

Windows 检查 原证据结构失败为 B13 六图放入仅收 Markdown 的报告目录。656f14fbe 逐一复核 SHA-256，将六图原样移动到 B 的 source/13-time-arc，更新六个相对引用。node scripts/check-development-evidence.mjs 再次通过 52 个变更与 730 对票据及报告。CSS 复检见 A16。未触发 Actions。

## 2026-12-26 · 凭据存储、计划与 Windows 独立桌面复核

独立桌面 退出和主题 4/4，公开示例及启动页 2/2，两尺寸整页仍在 SSH 入口失败。未用局部试拍替代主页面验收。

## 2026-12-26 · Windows 实机与边界复验

部分。127、129 个变更文件格式检查分轮通过。网关与 SSH 控件首败已过，两组模块图在 Core 清理时失败。待修正归属验证与全仓门禁。 见Windows 回执。

## 2026-12-27 · Windows 工作台定向复核

独立桌面截图与专属 Core 5/5。邮件夹具禁启 Core，模块截图结束核实所有权与退出。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

ASAR 反例和发布目录重试与后续核验。首版行数与清理异常路径检查失败，修复后规模通过，归档写流结束再回读，19/19。仍待同一候选全套与正式制品。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

73cfca816 合并门禁和反例中 KnowledgeSearch.tsx 744 超出 738，ImageAndUnknown.tsx 456 超出 450。702848695 分离搜索结果和图片、未知预览职责。复核行数、静态检查、笔记界面类型及五份测试 132 项通过。本地枚举按四分片各 64 文件，590、350、317、335 例合计 1592，无漏项或重叠。新增用例后需重算。未运行 Actions。

## 2026-12-27 · 16:23 · 工作区和推送回查、目录撤权与实包看板

包内用例清单与发布校验。54900ded7 首测 24 过、4 败。原生监听用例合入后，实际常规 7 项，校验仍要求 6 项。c8efba188 明列监听和两卡整板用例，常规现为 8 项，完整包 9 项，独立凭据 1 项。按严格校验后的实际计数记录 macOS、Windows 结果，Linux 原有脚本按逐条摘要计数。63 项含错漏和重复反例均通过，未触发真实发行。

## 2026-12-27 · 16:41 · A01 长文同条件回读与 A23 四分片清点

Windows 本地门禁和四分片发现。eaf77a8f0 根 tsconfig 单项目通过。分片、工作流与类型覆盖契约 43/43，行数负例等 5/5，类型归属及 10 插件 684 能力通过。真实 Playwright --list 共 263 文件、1606 项。四组文件 66、66、65、66，分别 284、434、511、377 项，文件互斥、用例身份并集等于全集。两份 YAML 均解析，macos-26 一致。release.yml 的 package、linux-server 分别调用 scripts/verify-release-packaging.mjs，接入 check-asar-contents.mjs 的 verifyDesktopAsar 和 verifyServerArchive，保留三端安装包与 Linux 服务端。仅核查配置和发现，未跑全套或发布。

## 2026-12-27 · 18:38 · 文件树启动探测与目录删除缺口

对 0666ce5e0 产物执行 check-host-endpoints --assert，38 个签名初检 12 个未识别。压缩后静态 POST 使用反引号，浏览器上传是 EngineClient.uploadBrowserTransfer 的 PUT。检查器反例复现。d42694072 经 c8e9198d3 合入，识别无插值方法和特定的引擎上传形态，拒绝无法判断的动态方法、展开、错误接收者、错误方法和缺失路由。投影 21 项及传输 4 项通过。同一产物复核剩余 /api/delete-path 与 /api/trash/cleanup 两项未接入。文件树有一条新建目录预写后尝试删除的真实路径，另有未使用的上游删除逻辑，不能通过放宽检查移除这两项。

## 2026-12-27 · 19:13 · 已切至独立检出，目录提交时机与分片前提复验

历史失败清单与Windows 本机结果。保持四分片、完整发现与执行身份，补齐每片独立 Web 产物。行数按 e39ebed98 比较通过，工作流契约 13/13。剩余失败按实际用例核对。

## 2026-12-27 · 19:51 · 首次打开、组字和新一轮 Windows 分片

根项目复验、分片和来源及外部失败清单。未重新触发。
