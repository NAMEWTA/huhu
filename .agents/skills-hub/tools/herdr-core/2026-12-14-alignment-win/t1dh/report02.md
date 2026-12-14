# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dh（Windows 本机默认 Core，外部 Lead）
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\report02.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/ 下 [V01](../../../../dev/changes/2026-12-13-seven-integrated-verification/evidences/01-web.md) 和 [P01](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)，均未编辑。
- 执行结果 — done（实现与定向单测已交回，待 Lead 验证）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。父提交 5bb0210121738ab26f0127ed4f891e09332d9981，交付提交 31a00490ed3fe1ccad2643e1d2fbda8542fd6136。仅列名提交以下两份文件。提交后 git -c core.symlinks=false status -sb 未列出改动。终端交回，无附件。

- plugins/notes/src/engine/knowledge/document-policy.ts
- plugins/notes/test/knowledge-document-policy.test.ts

只读依据为主树 temp/skills-hub/dev/2026-12-13-seven-integrated-verification/tasks/01-web/win-engine-5fb5fc24d/。原版本 5fb5fc24d1c64e742ef1178bb36fd3a6f1390199 的 cpu-05.json 跨 29.13 秒。节点 85、276、465 分别从 handler、execute 内结果过滤、dispatch 内结果过滤经过 allowPath、allowOrdinaryFile、unregisteredCopy 进入 parseFrontmatter。这是采样跨度，不能全算作 YAML 时间。run.log 还记录了等待 Electron 关闭超过 30 秒，未证实本改动可解决该超时。

### 实现边界

- 复用 KnowledgeSnapshot.live 每次实时读盘返回的完整 SHA-256。历史和同步入口仍只接收文本，遇到 YAML 围栏时用现有 hashKnowledgeBytes 计算全文摘要。未使用路径、修改时间、尺寸或短版本作为复用依据。
- 选择模块内共用的 4096 项 FIFO 上限，覆盖 V01 千任务和千收件夹具并留出余量。集合只存完整摘要，成员资格只说明相同内容的 YAML 解析无错误、没有 documentPath 和受管标记。损坏、未闭合、受管或有转链的条目不加入。没有缓存原文、路径、解析树、回调、主体或授权结果。
- 命中仅跳过静态 YAML 分类。路径分区、生成标记、知识引用、当前墓碑、外发文本检查保留。即使首次没有 linked 回调，也不会把带 documentPath 的条目记成普通摘要。已登记资源继续由原 documentPolicy 检查作用域、恢复隔离及依赖。未修改 kernel、vault、前端、采样器、权限或计时。
- 新增 6 项单测，覆盖跨快照复用与三次读盘、同路径同时间等长替换，损坏 YAML 与同头部不同正文，转义键和两跳转链撤权再授权，同内容变更路径、墓碑与外发用途，登记后的作用域与恢复隔离，以及第 4097 项触发淘汰。

## 阻碍与接续

没有交回阻碍。大于上限的连续扫描可能反复淘汰。普通文件仍付出实时身份检查、读盘、散列和规范化成本，无实测提速结论。建议先保持 Windows 路径实现不变，单独比较本提交，再与 Lead 的路径工作整合，分别记录版本和制品。

### 未运行项

按派发单由 Lead 独占验证额度。本轮未运行单测、E2E、性能采样、类型检查、lint、格式检查、安装、构建或打包。未再派发或做独立审查。没有本提交的通过记录或收益数字。

### 待 Lead 验证命令

在整合候选根目录按资源门槛逐项串行执行。V01 沿用原票的实际前台显示条件、配套桌面和 Web 制品，P01 沿用首轮负载和外部进程树采样。以下 P01 命令单列业务校准入口，资源裁决沿用首轮 win-mixed-calibrate/argv 的采样包装。

~~~powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run plugins/notes/test/knowledge-document-policy.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-lexical-reuse.engine.test.ts
pnpm build
$root = 'D:\Document\code\huhu\temp\skills-hub\dev'
$run = Join-Path $root ('2026-12-13-seven-integrated-verification\tasks\01-web\win-yaml-' + [guid]::NewGuid().ToString('N'))
$env:HUHU_UX12_MOTION = '1'
$env:HUHU_UX12_OUTPUT = "$run/metrics"
pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280' --trace=off --workers=1 --retries=0 --output="$run/results"
$dir = Join-Path $root ('2026-12-08-whole-system-performance\tasks\01-baseline-and-invariants\win-yaml-' + [guid]::NewGuid().ToString('N'))
$env:HUHU_MIXED = 'calibrate'
$env:HUHU_MIXED_OUT = "$dir/business"
pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration' --workers=1 --retries=0 --output="$dir/results"
~~~

复测应核对热路径解析次数下降且读盘仍逐次发生，V01 任务、账本、收件与退出均按原断言记录。P01 继续核对双主体可见集、搜索结果、异端读回、计划唯一通知与资源完整性。单测通过仍需独立核实端到端结果。

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/02-scoped-search.md)。
