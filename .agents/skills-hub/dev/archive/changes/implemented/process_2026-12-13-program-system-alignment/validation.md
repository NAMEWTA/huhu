# 历史缺口和本候选验证清单

[整体编排](program.md) · [七项判据](../process_2026-12-13-seven-integrated-verification/spec.md) · [性能协议](../refactor_2026-12-08-whole-system-performance/validation.md) · [Wiki S8](../feature_2026-12-12-markdown-wiki-memory/spec.md#s8-真实入口和验收) · [工作台 U17](../feature_2026-12-12-workbench-ui-ux/tasks/17-integration.md)

本页是待执行清单。历史结果只说明被测对象。V03 保管旧失败和跳过项去向，U17、W 各票与 P09 分别交付设计、领域和性能验收，组合 04 复核整批。每项记录原版本及用例、原结果、补跑条件、本候选对应入口、最终结果、原件路径和负责人。路径变化用行为及断言对照，禁止把少跑的用例算成通过。

## 本批测试范围

[用户于 2026-12-13 确认](source/request.md#2026-12-13-原型确认与交付要求)，U、W、P、V 和四张组合票均只在当前宿主机运行测试。本次编排所在主机为 Linux x86_64。执行时记录实际系统、架构和工具版本。下列历史清单保留原平台和条件，验收按本节取适用项。

- **本机可执行就测。** 涵盖本机适用的单测、Electron、Web、H5 仿真、CLI/MCP、隔离 SSH、AppImage 和 Linux Server 等。能在项目内准备的构建、夹具与隔离服务按计划准备。测试失败、构建错误和功能缺失须定位修复。资源暂时不足按项目规则排队。
- **本机无法执行就跳过。** 逐项列出测试名、缺失条件和未验证范围，标为未运行或条件跳过，不计入通过，不阻塞本批。无需另找 Windows、macOS、实体手机、第二台电脑或搭建跨平台虚拟机。缺少授权账号、设备或外部服务时继续其余验证。仿真结果只用于对应环境。
- **发布支持范围保持不变。** 本地核对发行配置，不等待异平台构件或发布 CI。依[发布工作流](../../../../../../../.github/workflows/release.yml)，推送 `v*` 标签或手动触发可启动打包，CI/CD 生成 Windows x64、macOS arm64、Linux x64 桌面包和 Linux amd64 Server 包。标签流程在打包成功后汇总校验和并创建草稿 Release，再由发布者确认发布。普通 `main` 推送不触发此工作流。打包成功也不能记作异平台实测通过。

## 一　先核实旧证据

长期入口为[原批结论](../process_2026-12-05-program-issues-21-24-25/evidence.md)、[修复清单](../process_2026-12-05-program-issues-21-24-25/review-closure.md)与[原 11 条旅程](../process_2026-12-05-program-issues-21-24-25/program.md)。以下历史目录在本机 `temp/skills-hub/dev/2026-12-10-seven-release/` 下。原件不随 Git 分发，异机缺件先查摘要和原运行身份，仍缺则列待补。

| 历史目录或版本 | 已有结论 | 接续责任 |
| --- | --- | --- |
| `frozen-758a21e44f124156a35f8b345d07e142fe7f44f2/` | `journey-index.tsv` 为 1,185 过、63 跳、4 失败。四例原样复跑通过。`tests.log` 为 4,122 过、9 跳、2 项 Wiki 失败，同文件两次复跑均 6/6。 | V03 回读 `review-index.md`、`integrated-rechecks/run.log`、`recheck-*-knowledge-wiki.engine.test.ts.log` 和专项。先保留失败，再核对相同断言或替代行为。 |
| `frozen-6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d/` | 关联复验 74 项，专项 15 项，原签图 24 项，自动输入 45 项。60 Hz 动效 11 组中 Web 1280 未过。AppImage package 首次 SSH 超时未归因。 | V01、02 读 `artifact-commands`、`artifact-status.tsv`、`motion-actions.tsv`、`packaged-runs.tsv`。V03 追 `program-journey-coverage.tsv`、`historical-regressions.tsv` 及附加原件。旧包仅标识原样本。 |
| `d740dfbeb` 至本轮检出 | 六项修正有定向复验。旧全量、旧实包和旧独立审查未覆盖修正后的整批。 | U01、05、06、08–10 和 V03 重查普通展开、作者夹具、粗指针九点、任务图空格、首批前插、嵌套分隔、CLI/MCP 文案及 CI 位置。 |

### 首轮失败与波动

| 原问题 | 本轮怎么验 | 负责票 |
| --- | --- | --- |
| [首扫](../../../../../../../tests/e2e/shell.spec.ts) P04 三个清单、[SSH](../../../../../../../tests/e2e/workflows/ux-matrix.spec.ts) 1280×800 DPR 1.5 浅色 100% | 从清洁资料库核对扫描结果、自然默认、首屏状态及实际键盘焦点。保留首轮与复跑差异。 | U02、10、12，V03 |
| [大文档及输入](../../../../../../../tests/e2e/perf.spec.ts) | 严格模式 1 MiB 打开至可编辑 ≤500 ms，5,000 行实时预览输入 P95 ≤16 ms。另复查 `665e7fff0` 万篇树 8,815/4,688 ms 波动，保持 6 秒门槛，独立与固定前序各 5 次起。 | P01、03、06，U04 |
| [Wiki 发布和并发](../../../../../../../plugins/notes/test/knowledge-wiki.engine.test.ts) | 查构建仍为 running、并发重建 NOT_FOUND 的发布时点与故障隔离。契约 2 改验过期缺口、显式原文和授权历史，保留原子发布、人工段落和并发断言。 | W03、04、07 |
| Web 1280 慢帧、长任务、标题不符 | [V01](../process_2026-12-13-seven-integrated-verification/tasks/01-web.md)跑完整任务、账本和收件，保留最差 30% 与 6 个非 GC 长任务的历史样本。核对先选 0 再点 1，分辨预选与缩窄。按[同窗方法](../process_2026-12-13-seven-integrated-verification/tasks/02-traces.md)比较次数、总耗时、中位及 P95。 | V01、02，U05–07，P04、06 |
| AppImage 首次 SSH 工作区超时 | [V02](../process_2026-12-13-seven-integrated-verification/tasks/02-traces.md)用 package 模式，按代次追创建、刷新与导航。原重试缺参数及随后两次 6/6 分列。 | V02、U10、组合 03 |

## 二　条件跳过逐组去向

以下为 `758a21e44` 首轮的 63 条 E2E 和 9 条 Vitest。专项可能已有结果。先核对原 SHA、宿主、夹具、触发开关、原件与代码变化，符合本次条件才复用。原应用、代码或设备改变时按影响补验。最终清单以新候选实际收集项为准，尤其检查新增的输入与动效旅程。

| E2E 原跳过数 | 入口与启动条件 | 本批覆盖 |
| --- | --- | --- |
| 6 | [大库](../../../../../../../tests/e2e/knowledge/huge-vault.spec.ts) 1 条用 `HUHU_E2E_HUGE_VAULT=1`。[perf](../../../../../../../tests/e2e/perf.spec.ts) 的笔记 3 条、历史 1 条、邮件 1 条分别启用 `HUHU_NOTE_PERF`、`HUHU_AGENT_HISTORY_PERF`、`HUHU_MAIL_PERF` 为 1。 | P01、06、08，U04、08、09。十万文件树与万篇启动分列。核对笔记、历史分页、同 MIME 反复读取成本。 |
| 7 | [Windows 原生标题栏](../../../../../../../tests/e2e/window-chrome.spec.ts) 6 条，[原生 Pi 历史](../../../../../../../tests/e2e/shell.spec.ts) 1 条需 `HUHU_PI_HISTORY_E2E` 和本地 Core。 | U02、09，V03。当前 Linux 主机跳过 6 条 Windows 窗控。Pi 历史按本地 Core 条件单独核对分支、恢复和跨 Space 定位。 |
| 21 | [A09](../../../../../../../tests/e2e/helpers/a09/run.sh) 需已存在的输出父目录和同候选桌面、Web 构建。脚本还运行配套用例。 | U17。旧六套原型只作历史对照。逐项保留业务断言，在已确认变更处同步换用新场景，旧指纹不得当作 P7 签收。 |
| 9 | [动效主组](../../../../../../../tests/e2e/workflows/ux-motion-budget.spec.ts) 原 6 条与[补充组](../../../../../../../tests/e2e/workflows/ux-motion-extra.spec.ts) 3 条。用 `HUHU_UX12_MOTION=1` 和独立 `HUHU_UX12_OUTPUT`。 | V01、02，P09。按现行两份 spec 全部采样，含独立 Web、H5 和延迟退场，60/120 Hz 分开，不照旧 9 条限量。 |
| 15 | [工作流](../../../../../../../tests/e2e/workflows)中 close、dashboard、external-agent 各 2，external-task-web、gateway、git 各 1，task-journey、web-terminal 各 3。 | V02、03。按[隔离包装器](../../../../../../../scripts/accept-linux-candidate.sh)逐模式追到实际测试名。旧包 17 模式 31 项与跳过清单有重叠，不能相加。常规 Playwright [排除 packaged](../../../../../../../playwright.config.ts)。 |
| 5 | [LAN 客户端](../../../../../../../tests/e2e/helpers/run-lan-client-baseline.sh) 1、[部署](../../../../../../../tests/e2e/workflows/linux-server-deployment.spec.ts) 2、[反代](../../../../../../../tests/e2e/workflows/linux-server-reverse-proxy.spec.ts) 1、[原生输入法](../../../../../../../tests/e2e/helpers/ui09-ime/run.sh) 1。 | V03、U16、17。核对 LAN 所需本地镜像、Node 及 HC。部署与反代分别启用 `HUHU_SERVER_DEPLOYMENT=1`、`HUHU_SERVER_REVERSE_PROXY=1`。保留隔离环境、重启与 IBus 中文输入证据。 |

| Vitest 原跳过数 | 受影响文件与条件 | 核对方法 |
| --- | --- | --- |
| 6 | [CLI](../../../../../../../apps/cli/test/headless-engine.test.ts) 2、[SSH](../../../../../../../plugins/ssh/test/identity-certificate.test.ts) 2、[机器](../../../../../../../plugins/homecli/test/hc-machines.test.ts) 1、[运行时](../../../../../../../plugins/homecli/test/hc-host-runtime.test.ts) 1。 | 旧两版 `unit-extra-status.tsv` 和 `unit-*.log` 已有专项。V03 查 `HUHU_HEADLESS_SECRET_SERVICE_TEST`、`HUHU_TEST_OPENSSH_SSHD`、`HUHU_TEST_HOMECLI_HC`、`HUHU_TEST_OFFICIAL_HC_INSTALL` 的实际隔离条件。复验不触碰用户全局安装。 |
| 3 | [Windows Agent](../../../../../../../plugins/homecli/test/agent.test.ts) 1、[HC 洪流](../../../../../../../packages/herdr-client/test/attach.live.test.ts) 1、[任务对账](../../../../../../../plugins/tasks/test/activity-reconciliation.test.ts) 1。 | V03、P08 将 Windows 专项列为本机未运行。Linux 下按独立 HC 配 `HUHU_ATTACH_FLOOD_PROBE=1`、`HUHU_F11_BENCH=1` 逐文件安排。 |

## 三　新增目标须补的证明

1. **U17 视觉与操作。** 按[23 组场景](../feature_2026-12-12-workbench-ui-ux/screens.md)逐条记录 276 个入口对应的产品页、前提、用户确认状态、正反操作和证据。P7 已全部确认。模拟工具和纯演示数据单列，不能当作产品通过。沿用[模块输入](../../../../../../../tests/e2e/workflows/ux-module-inputs.spec.ts)的 `HUHU_UX_WALK=1`、键盘、真实输入法、触摸与专业渲染专项。按[历史视觉矩阵](../../../../../../../tests/visual/a09-matrix.spec.ts)复核主题、密度、字号和登录覆盖，另列新视口与新入口。核对同内容、主题、字号、密度、缩放下的截图、像素、命中、逐帧时序、打断和减少动效。补足现有用例缺少的 P7 对照，按[八种配色](../feature_2026-12-12-workbench-ui-ux/design.md#全高功能栏和局部强调)联验设置预览、桌面栏、抽屉、主要操作与快捷菜单，不能改旧截图迁就产品。
2. **运行环境。** 分列本机 Electron、独立 Web、H5 仿真、Linux Server 和本机能运行的浏览器。第二台实体电脑、真实 LAN、Safari、Android Chrome、iPhone Safari 及其软键盘、安全区、旋转和后台恢复只记录实际覆盖情况。原批 A01、G05 例外及自动操作加逐项读图只适用当时范围。人工操作、真实 Agent、终端、SSH、邮件、保险箱和模型链路各自记录隔离目标、授权和副作用。
3. **Wiki。** 按[原计划覆盖表](../feature_2026-12-12-markdown-wiki-memory/plan.md)逐条核 S8 A–H、[归档 A5](../feature_2026-12-12-markdown-wiki-memory/archive.md#a5-验收时间线)与[知识索引对照](../feature_2026-12-12-markdown-wiki-memory/design.md#如何判断复用有价值)。检查模型请求数、错误与中断、热查零重复分词、改单页、撤权、旧备份和分发残留。CLI/MCP 用真实客户端，不因工具可见推定资料有权。
4. **性能。** P01–09 按[协议](../refactor_2026-12-08-whole-system-performance/validation.md)保留相邻 A/B、相同输入和独立预期。验启动、受限检索、外写、任务详情和图、事件、审计、传输及到期回执。按协议交错重复测量，核对排空、稳态、长时、恢复和全树资源。混合组要求 MCP 查询、Web 编辑与异端读回、附件核验、唯一计划回执均正确按时。只对可比范围给出 G、区间和负面结果。
5. **组合。** 回查原批旅程 1–9 的持续适用部分，特别是插件停用恢复、任务提醒和邮件投递、公开宿主对账、授权撤销、终端普通环境变量、原生输入及核心控件传播。再走[本批三条组合路径](plan.md#组合验收票)。独立两轴审查覆盖最终差异、运行原件和失败处置。

**P7 连续操作补验。** [组合 02](tasks/02-workbench.md)接收件转档案、`index.md` 共享会话、子目录与附件权限。用[档案标签 E03–E05](../../../../../../../tests/e2e/workflows/archives-tabs.spec.ts)和[会话落盘](../../../../../../../tests/e2e/knowledge/session-archives.spec.ts)核对。[组合 03](tasks/03-sessions.md)接统一提交图和 SSH 往返。复用 [hc10](../../../../../../../tests/e2e/agents/hc10-change-graph.spec.ts)、[版本与窄屏](../../../../../../../tests/e2e/workflows/versioning-ux11.spec.ts)、[SSH 工作区](../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)。已有用例未覆盖的新路径由模块票补齐，Lead 同候选串行执行。记录原始对象标识、返回焦点、写入或连接次数和逆向路径，关联到 U17。当前均待产品实测。

## 四　由 Lead 集中执行的顺序

- 开发时实施者只跑 `pnpm exec vitest run <单个受影响文件>` 并写 Playwright 用例。Lead 按 `pnpm e2e <spec路径> -g '<用例名>' --workers=1` 选择相关路径。开发期间不跑全量。
- 最终验收先回收已交付 worker，按[合并与分支收尾](goal.md#合并与分支收尾)在一个干净的 `main` 检出冻结完整 SHA、依赖、工具版本、平台、插件、数据、时钟、浏览器和制品摘要。核对 Node 24、pnpm 12.10.1 和提交锁定的 Electron、HC 与浏览器。按[根配置](../../../../../../../package.json)与[CI](../../../../../../../.github/workflows/ci.yml)逐项串行核对版本和证据结构、`pnpm format:check`、`pnpm lint`、`pnpm knip`、`pnpm typecheck`、[领域核验](../../../../../../skills/dev-formal-verify-huhu-domains/check.mjs)、`pnpm test`、`pnpm test:vendor`、`pnpm build`、适用的 Web 与 Server 构建、`pnpm e2e --workers=1`。每个全量套件同一候选集中一次，Vitest 最多 3 个内部 worker。专项按实际未覆盖范围逐项执行。
- W02 与组合 04 在本机可构建的清洁输入和带旧缓存输入下核对 Linux 桌面构件、Server 归档和容器上下文。按条件执行[干净服务包首登与重启](../../../../../../../tests/e2e/workflows/linux-server-package.spec.ts)、AppImage 各模式、安装和包内验证。其他发行目标在本机核对工作流与资源清单。标签、正式附件校验与回读在另获发行授权后执行。
- 开始及运行中遵守[本机硬限制](../../../../../../../AGENTS.md)。记录开始时资源、峰值、失败与重试，首轮证据只读。包装器固定输出位置时保留原标识并按[证据规则](../../../../../../skills/dev-verify/references/evidence-storage.md)收集到本轮目录。脚本返回成功后还需核实实际执行数、跳过原因、用户路径和副作用。
