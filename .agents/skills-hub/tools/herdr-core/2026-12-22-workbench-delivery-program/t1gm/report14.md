REQUEST_CHANGES

# A11 独立只读差异审查

审查对象为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1` 的 `feat/a11-builtin-registry-and-boot-split`，范围 `8087068201d5e5eab9fe4d6e467f7732ccc20293..309eb5c355f487ba59404b94e3717aa80c6a3b32`。单提交，24 文件，+1801 / −796。下列行号均以目标提交为准。

原始 10 个清单及现有 12 组反例均得到预期结果。另加的内存反例暴露两处离线漏检，M09 的依赖逆序清理也缺少保证。未发现当前十插件已出现启动或回滚故障。

## Blocking

### B1　必需依赖发生漂移时校验仍返回成功

- `scripts/check-plugin-manifests.mjs:144–168` 仅在第 158 行比较 `optionalDeps`。`packages/contracts/src/builtin-plugin-meta.ts:4–18` 没有必需依赖约束。`packages/contracts/src/plugin-manifest.ts:44–45` 区分 `dependsOn` 与 `optionalDeps`。
- 从真实 `readDeclarations()` 快照分别深拷贝三次，给 `manifests.tasks.dependsOn` 赋值 `["nonexistent"]`、`["tasks"]`、`["safe"]`。三次调用 `checkPluginManifests(snapshot, report)` 均返回 0，报错数组均为空。原始 `plugins/tasks/huhu-plugin.json:8` 为 `[]`。
- `apps/engine/src/builtin-engine-registry.ts:124–131,369–377` 解析并注册此清单。`packages/kernel/src/plugin-manager.ts:361,429–465` 用硬依赖决定级联停用、启动顺序和阻塞条件。例如默认开启的 Tasks 增加对默认关闭的 Safe 的依赖，会改变新库行为。
- 收口建议：当前十插件均无硬依赖，可先将缺省归一为 `[]`，拒绝任何未声明硬依赖。如允许非空，须与登记契约对照，并校验缺失目标与环。补对应负向夹具，保留可选依赖独立语义。

### B2　等价的属性写法可使私有能力从校验中消失

- `scripts/check-plugin-manifests.mjs:15–36,85–88` 从源码补齐无公开描述符的能力。第 28 行以 `prop.name.getText(file) === "name"` 匹配，字符串属性名会带引号。无法识别时静默跳过。
- 仅在进程内拦截 `readFileSync`，把 `plugins/homecli/src/engine/dispatch-capabilities.ts:59–63` 第 62 行的 `name: "homecli.workspaces.targets"` 换成 `"name": "homecli.workspaces.targets"`，运行时含义不变。重新调用真实 `readDeclarations()`，校验原清单返回 1，误报 `homecli.capabilities: extra homecli.workspaces.targets`。接着仅从该快照的清单删除此项，校验反而返回 0。源码仍注册此能力。
- 建议优先从注册和校验共用的私有能力声明取名。若保留 AST 读取，按属性语义取名，至少覆盖标识符、字符串键及别名，无法判定的私有注册给出文件位置。补一对直接经过源码提取的正反例。现有 12 例从提取完成后的快照开始，覆盖不到这一层。

### B3　M09 依赖逆序清理测试依赖注册先后

- `packages/workbench-app/src/builtin-ui-registry.ts:21–30,88–111,124–147` 按登记顺序启动，按 `active` 插入顺序倒排停用。单插件内部释放栈成立。条目未描述跨插件依赖，也没有校验传入的顺序。
- `packages/workbench-app/test/builtin-ui-lifecycle.test.tsx:9–30,121–140` 先启动 HomeCLI，再注册名为 `dependent` 的空贡献条目。此例能证明后启动先释放、一个释放器抛错后仍继续清理，未建立实际依赖关系。
- 独立调用真实 `BuiltinUiRegistry`，为两个条目各登记记录 ID 的释放器，固定启用参数 `["homecli","dependent"]` 后切到 `"pending"`。先登记 HomeCLI 时得到 `dependent → homecli`，交换登记顺序后得到 `homecli → dependent`。若后者依赖 HomeCLI，就会先释放它所需的连接。
- 建议让代表夹具明确表达资源或硬依赖，令注册顺序与依赖顺序相反，证明停用后依赖者先释放且监听清零。若约定由上游保证拓扑顺序，应在入口保证或拒绝乱序，并测试这一约束。勿以可选依赖构图，Tasks 与 HomeCLI 互为可选依赖。当前十插件无硬依赖，此项是验收保证缺口。

## Non-blocking

- `packages/workbench-app/src/builtin-ui-registry.ts:3–12,32–50,149–160,185–251` 有十个可静态分析的字面量 `import()`，同时保留同步导入。加载函数按模块 ID、所有者和组件检查缺项，失败清缓存。测试主动调用错误视图并点击重试。`workbench.tsx:219–226` 当前同步注册，生产页面尚无该异步重试链路。按本次实施边界，后续 A14 应在真实页面验收拆包和错误恢复。
- `apps/engine/src/boot.ts:149` 将描述符预声明改为登记表顺序，首项从 Notes 变为 MCP。`packages/kernel/src/capabilities/define.ts:201–203` 的 `knownNames()` 保留插入序。已查的目录消费点 `dispatcher.ts:113–116` 与 `capabilities/system.ts:109–113` 会排序。未见展示或启动顺序回归，后续应避免将原始枚举顺序当作显示契约。

## 逐项复核

- **分层与 K12。** `packages/contracts/src/builtin-plugin-meta.ts` 无导入，包子路径与 `src/index.ts` 同源。Tasks、Notes、Automations、MCP 新库默认启用，十项均为 `vault-open`。应用层分别装配 Engine 与 UI，未见新增反向依赖。`packages/kernel`、权限表、独立进程与摘要信任代码均无差异。`boot-gateway.ts:73–76` 及 `boot.ts:192–193,282–294,313` 保留准入、摘要及授权委托。
- **启动与回滚。** `apps/engine/src/boot.ts` 从 979 LF 降至 388 LF。第 105–153、174–217、317–359 行及 `boot-vault.ts:17–25,54–73,100–104`、`boot-transport.ts:30–78` 保持原序。共享关闭 Promise，先按登记正序执行 `onStop`，再逆序逐个等待 `defer`。关停失败聚合，启动与回滚同时失败保留原始 cause。先停止接单，再回收端点、监听、插件、观察器、索引等，最后释放 Vault 锁。第 294 行加载外部元数据，第 323–332 行先协调内置插件，等待私有监听成功才启动外部插件。
- **装配与实例。** `builtin-engine-registry.ts:103–379` 的登记顺序保持 MCP、Tasks、Notes、Ledger、Mail、Safe、HomeCLI、Automations、Versioning、SSH。第 182–189、320–323 行将 Safe 状态和计划运行时保存在每次启动创建的上下文中，释放时核对实例。`boot-home-summary.ts:92–103` 的卡片顺序保持 SSH、Git、Automations、Tasks、Notes、HomeCLI。`boot-package-hooks.ts:29–86` 保留 Ledger → Safe → Mail 快照锁序，停用时仍参与，恢复校验依次为 Safe、SSH、Mail、Ledger、HomeCLI。`boot-health.ts:8–28` 先报技能问题，再按启用状态检查 HomeCLI、Safe。
- **ACC-SY-08。** `apps/engine/test/engine.test.ts:1331–1340,1397–1403` 对应 A05 已在发布后回收替换密文的行为（`plugins/safe/src/engine/store.ts:477,485`）。独立构造未引用密文，核对来源集合及字节不变、恢复端仅含有效版本和必要文件，仍验证并发等待、哈希、解锁回读和缺件拒绝。未见断言削弱。
- **UI。** `builtin-ui-lifecycle.test.tsx:33–119,142–161` 使用 HomeCLI 实际命令、卡片和设置页，角标和连接由 EventTarget 模拟。检查同一 Promise、点击重试、停用后迟到成功和失败丢弃、重新启用及旧注销器不影响新登记。监听计数支持该夹具的回收结论，跨插件顺序见 B3。离场检查、邮件未读刷新、Safe 当前端点判断、SSH 停用后仍归 kernel 的授权面板、TaskQuickDraftConnection 和 LedgerDeletionConnection 均保留。
- **清单及派生配置。** HomeCLI 补五项能力，Tasks 补 `tasks.dispatch.summaries`，Notes 补 `wiki.activity` 并仅从命令移除 `notes.openDaily`，能力和页面调用保留。Versioning 补 `git.history`、`sync.preview.file`，Safe 的 `safe.lock` 命令一致。桌面排除列表与 CSS 前缀取自共享元数据，覆盖 MCP、`mail-`、`mcp-`。桌面配置第 1 行的相对 `.js` 导入经 Vite 实际读取及定点 TS 检查通过。未更改 `.oxfmtrc.json`，未见兼容分支或全仓重排。

## 只读范围、实际命令与验证边界

Windows PowerShell，Node v24.21.0。对照任务 11、架构审计第 2–4 节及 `t1gn/task14.md`、`t1gn/report14.md`。审查覆盖上述范围全部 24 文件及关联调用方。未编辑目标检出、切分支、安装依赖或创建工作树。以下列实际使用的命令及探针要点，长内联脚本省略。

- `git status --short --branch`、`git rev-parse HEAD`、`git merge-base 808706820 309eb5c35`、`git diff --stat`、`git diff --name-only`、`git diff --check 808706820 309eb5c35`、`git diff`、`git show`、`git grep -n`、`Get-Content`、`Select-String`。目标检出干净，差异空白检查通过。
- 经共享 `with-verify-slot.mjs` 串行运行 `node scripts/check-plugin-manifests.mjs`，退出 0，10 插件、659 能力。`node scripts/check-css-classes.mjs` 退出 0，1742 个类、55 个历史例外。Vite 内存读取，未见开库、激活插件或启动服务。通过 `node --import=data:… scripts/check-plugin-manifests.mjs` 观察常用 fs 写操作及 Socket.connect，成功运行捕获 0 次。另观察到 Windows 下 Vite 查询 `net use`。观察范围仅限所挂接的 Node 接口。
- 独立探针的受限权限、标准输入或替换 child_process 接口的尝试曾在 Vite 内联 YAML 时因 `require` 不可用失败。改用原 CLI 入口与内存预加载复验成功。用 `registerHooks` 在进程内调用真实校验和登记表，原快照返回 0，逐项执行 `apps/engine/test/plugin-manifests.test.mjs` 的 12 个变异，全部返回 1 且命中逐项预期错误。另测 B1–B3，未写回源码或清单。
- `node --permission --allow-fs-read=* -` 调用 TypeScript Compiler API，读取各包 tsconfig，noEmit，仅对改动的 16 个 TS/TSX 文件逐文件取语法与语义诊断。桌面 1、Engine 9、Contracts 2、Workbench App 4，均无诊断。
- 本次未运行 Vitest、E2E、全仓类型检查、lint、knip、格式化、构建或打包。实施方记录为 13 文件 139 通过、0 失败、5 条件跳过，含启动首轮超时及 ACC-SY-08 首败后的复测，未计作本次独立运行。无仍在运行的审查任务。返修后由 Lead 串行执行整合门禁，补验平台条件用例、桌面打包与 E2E，另行提交 120 列格式基线。
