# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d7
- task — task05.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\task05.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\report05.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\06-inbox.md（由 Lead 维护，本轮未编辑）
- 执行结果 — done（实施交回，等待 Lead 验收）

## 成果与运行指针

- 已核对本机 Core 的 HC_TERMINAL_ID、topic.md、manifest.tsv 与任务路径。工作目录为 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。源码观察和 Git 指针从终端交回，无附件。
- 派发基准为 064e17bb7a291d31f07b784da29533d0c2405666。共享分支上另有提交，本轮实际父提交为 bec7c8302a8ecc08594fd9767cf03598a023f5a7。
- 本轮提交为 14506644ed0bab9fe9279888c981c3d085fd7ada。使用 git -c core.symlinks=false commit --only -- 按下列 12 个文件列名提交。未改知识引擎、其他分工、.claude 或业务报告。未再派发、合并、推送或清理。
- 延续 report04 的 U06 表单和入口。前端先按主树 zh-modern-web-guidance 执行 search 与 retrieve，保留提交期间的禁用、错误反馈和草稿。提交 fields.expected 包含用户确认的完整目录 path、按顺序排列的字段名与类型 fields、类型 index.md 的内容版本 templateVersion。无模板文件时版本为 null。失败刷新类型供重新确认。
- inbox.convert 保留按来源 ID 排队、输入摘要、来源版本检查和幂等重交。用 repo.preparePatch 在内存准备来源步骤，按转换 UUID 暂存到本次调用的进程内服务，返回或失败即撤销。仅 plugin:inbox 的非委托 archives.create 能凭有效 UUID 取用。外部请求不能指定来源写入步骤或权限函数。原调用与嵌套创建各自复核实时授权和取消信号。
- archives.read 未包含 archives.types.list。直接调用 inbox.convert 且未提交 expected 时，按明确 type 和 name 固定精确目录，在获准进入 archives.create 时读取并固定当时的模板，之后各写入点复核。收件插件未扩权。普通 archives.create 沿用 uniqueName 的名称整理与同名四位后缀。
- 转档案使用已有 pendingCreations、OperationLog 和 VaultFiles.withCommit。排队后检查类型目录身份、模板版本、字段定义、来源版本和同级名称，通过非递归 mkdir 独占目录。按 NFC 和小写匹配同名目录及文件，拒绝隐式改名。目标正文、稳定 ID 表、转换凭据、来源处理结果顺序写入同一份操作日志。每次发布与最终确认前复核，来源最后写。仅在日志已提交、凭据路径与来源版本均符合预期时结算。响应丢失后的重交复用原结果。
- 文件由操作日志回滚，常规失败仅尝试移除身份仍匹配且为空的本次目录。操作仍处于 prepared 或 needs_attention 时返回 WRITE_PARTIAL、操作 ID 和恢复入口。

### 提交文件

- packages/contracts/src/archives.ts
- plugins/inbox/src/engine/index.ts
- plugins/inbox/src/engine/service.ts
- plugins/inbox/src/ui/InboxModule.tsx
- plugins/inbox/src/ui/archive-destination.ts
- plugins/inbox/test/inbox-actions.test.tsx
- plugins/inbox/test/service.test.ts
- plugins/notes/src/engine/archives/capabilities.ts
- plugins/notes/src/engine/archives/service.ts
- plugins/notes/src/engine/service.ts
- plugins/notes/test/archives.test.ts
- tests/e2e/workflows/inbox-u06.spec.ts

## 阻碍与接续

本轮无实施阻碍。尚有以下边界需 Lead 实测。

- OperationLog 为多文件操作提供回滚与恢复，文件逐步发布，外部进程可能观察到中间状态。目录创建本身不在文件操作日志中。进程在建目录后硬退出、卷无法提供稳定目录身份、目录被替换或第三方写入内容时，可能留下空目录或需人工核实的内容。重试遇占用会拒绝，须先按操作 ID 核对恢复详情、原件和目标目录。不会递归删除第三方内容。
- 写入队列在本进程内协调。模板在各提交点复读，无法排除其他进程在检查与系统调用之间直接改盘。请在 Windows 实测重名文件、空目录、大小写和 Unicode 等价名、真实撤权、模板并发保存、跨进程替换、异常退出恢复与响应丢失。直接调用方如需保护打开表单到发送请求之前的模板，请显式传入 fields.expected。
- 档案类型 DTO 新增 templateVersion。请 Lead 在整合版本核对相关能力声明、客户端类型与外部工具输出。未改生成物。report04 中跨模块返回入口和档案改名后的持久关联仍由原票跟踪。

### 未运行的验证

按 task05 的独占额度约定，未执行任何验证、安装、构建或开发服务。单测、Playwright、类型检查、lint、契约生成检查、视觉取证、性能与 Windows 手测均无通过结论。

### 待 Lead 串行执行

按主树资源门槛与整合检出条件逐条执行。以下是定向用例与命令。

- plugins/inbox/test/service.test.ts — U06 档案目录或字段预期不符时不绑定来源、不写入目标。U06 档案提交时取消、撤权或重名不改来源，恢复后同一版本仅提交一次。目标 archive 回执丢失后依靠创建凭据结算，同一来源重交只返回原结果。
- plugins/notes/test/archives.test.ts — U06 收件转档案。等候提交时目录、文件、模板、来源变化分别拒绝落盘且不自动改名。正文已写、来源已写两个阶段撤权回滚，保留原件并允许同名重试。同一名称并发仅一次成功，普通创建仍追加随机码。
- plugins/inbox/test/inbox-actions.test.tsx — U06 转档案保留分类型草稿，字段无效、重名和撤权都不写来源，失败可重试。
- tests/e2e/workflows/inbox-u06.spec.ts — 新增「U06 预检后抢名或改模板均不写来源，重新确认后仅建预期目录」，通过真实竞争请求插入两次写入，核对服务错误、原件字节与版本、草稿、他人正文及最终目录。复跑「U06 非默认档案模板、取消、重名、来源回跳和重载后还原」。
- tests/e2e/workflows/workbench-pages.spec.ts — F07：丢失转换响应后重开工作台，三类转换只返回原目标。

    $env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
    $env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
    pnpm exec vitest run plugins/inbox/test/service.test.ts -t 'U06|回执丢失'
    pnpm exec vitest run plugins/notes/test/archives.test.ts -t 'U06 收件转档案|同名追加 4 位随机码'
    pnpm exec vitest run plugins/inbox/test/inbox-actions.test.tsx -t 'U06 转档案'
    pnpm exec vitest run apps/engine/test/engine.test.ts -t 'inbox/archives'
    pnpm exec vitest run plugins/notes/test/domain-exposure.engine.test.ts -t 'inbox conversion retains source and target bodies'
    pnpm e2e tests/e2e/workflows/inbox-u06.spec.ts -g 'U06 预检后抢名|U06 非默认档案模板' --workers=1
    pnpm e2e tests/e2e/workflows/workbench-pages.spec.ts -g 'F07' --workers=1

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/06-inbox.md)。
