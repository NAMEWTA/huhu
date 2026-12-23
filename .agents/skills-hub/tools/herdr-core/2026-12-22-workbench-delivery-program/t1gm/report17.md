APPROVE

# A11 第 4 轮独立只读复审

**本轮 B2.2 阻塞项已关闭。** 原先会接受过时清单的 HomeCLI 工厂反例，现已在注册行明确失败。SSH 预览与确认改为就地注册，未发现授权、通知或注册顺序回归。建议接受本次返修。

- 检出为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`，分支 `feat/a11-builtin-registry-and-boot-split`。
- 审查范围为 `63f0d8482ada03a5aca3ca7e4860ae4768f66fca..064676183e4079acd23d28c24144c683cad50163`。核对父提交和目标树 `978d3b151c61eb7a1be8560e1facbc6c4bd3d41f`，单提交 4 文件，+63 / −36，与返修回执一致。以下行号指目标提交，内存副本另行标明。
- 对照 `t1gm/task17.md`、前轮 B2.2 反例、`t1gv/report01.md`、`t1gn/task17.md` 与 `t1gn/report17.md`。

## Blocking

无。

## 复核证据

### 1. SSH 导入保留原有行为

- `plugins/ssh/src/engine/index.ts:19,615` 在原位置调用一次 `registerHostImport`，事件仍为 `entity.changed`、`op: "updated"`。仓库 TS、TSX、JS、MJS 检索旧名 `hostImportCapabilities` 无匹配。未保留旧入口、外层解构或重复注册。
- `plugins/ssh/src/engine/import/capability.ts:142–163,187–213` 从同一 api.vault 取得 files，在同次调用内创建并共享 key、externalScope 和 publish。两个 bindCapability 仍先构造完毕，再按 preview、confirm 顺序各注册一次。描述符仍由 `plugins/ssh/src/engine/capabilities.ts:762–763` 登记。
- 对照第 152–210 行，工作台与外部调用分支、可见路由、预览令牌、意图键与授权回调、写入前有效性复核均沿用原实现。逐主机通知、分组变更通知及分组失败返回 pending 的路径保留。
- **独立行为探针通过。** 在 Vite 内存环境加载目标提交的真实注册函数、处理器及输入输出 schema，使用内存主机与目录替身捕获调用。两项注册名称和顺序正确。两条模拟记录预览均 ready 且没有通知。替换来源文件名得到 VERSION_CONFLICT，外部调用缺意图依赖得到 INVALID_INPUT，两者均未写入。仅选第 2 行确认，模拟分组首次失败后以相同输入重试，状态从 pending 变为 saved，返回相同主机 ID。两次分别产生主机通知，仅分组成功时产生一次目录通知。

### 2. 元组追溯已删除，未证明安全的读取按注册点拒绝

- `scripts/check-plugin-manifests.mjs:64–83,237–245` 已移除查找工厂及推断 return 元组成员的代码。value 遇到数组解构的 BindingElement 直接返回未解析，调用方在实际注册行报告 `cannot statically resolve api.defineCapability name`。字面量元组也不例外。
- 重放第 3 轮完整反例。在读取 HomeCLI 派遣源码的内存副本时，仅将首项改为工厂内修改 `defs[0].name` 后返回元组并解构注册。真实 `readDeclarations()` 在副本 `plugins/homecli/src/engine/dispatch-capabilities.ts:81` 报上述错误，旧清单不再被静默接受。
- `scripts/check-plugin-manifests.mjs:202–235` 按最后一次属性定义检查自有数据属性。访问器、不明计算键、可能覆盖的展开、原型及未知属性均保守拒绝。别名沿用原对象检查，计算键的字面量解析与定义稳定性检查分开，避免自引用递归。
- 独立重放 `apps/engine/test/plugin-manifests.test.mjs:234–253` 的 11 个表驱动反例，均精确命中 `plugins/homecli/src/engine/fixture.ts:4` 及预期错误。另测 15 个反例，含直接数组、跳位、默认值、剩余元素、嵌套、别名、解构名称、可选链 getter、原型、覆盖键、展开与内核辅助函数包装，均在各自注册行拒绝。4 个安全读取正例均保留原名称，包含 `alias.name`。

### 3. 十插件清单与已有夹具

- 原始 CLI 退出 0，10 个内置插件、659 项能力、零漂移。真实声明中 `tasks.receipts.consume`、`ssh.hosts.import.preview` 和 `ssh.hosts.import.confirm` 各 1 次，所有者正确。额外提取的私有能力为 Tasks 1 项、HomeCLI 7 项、SSH 0 项，SSH 两项由已登记描述符计数。
- 在真实快照上重放 16 个清单变异，均返回 1 且命中预期诊断。7 组 HomeCLI 源码等价改写均保留全部 7 项及顺序，完整清单返回 0，删除目标后仅报告缺少 `homecli.workspaces.targets`。另重放 17 个不安全方法引用和 12 个对象写入或逃逸夹具，均命中预期报错行。

## Non-blocking 与验证边界

本轮无新增非阻塞发现。第 2 轮关于多个 UI 前置连续注销后逐项补回的建议仍在本轮四文件范围之外。本结论限于顾问方案和上述增量。

Windows PowerShell，Node v24.21.0。使用 `git status --short --branch`、`git rev-parse`、`git log --oneline`、`git diff --stat`、`git diff`、`git show`、`git grep` 及 `Get-Content`。增量及 `808706820..064676183` 的 `git diff --check` 均通过。目标检出前后干净。

经共享槽位串行执行以下只读检查。

- `node --check scripts/check-plugin-manifests.mjs`、`node --check apps/engine/test/plugin-manifests.test.mjs` 和 `node scripts/check-plugin-manifests.mjs` 均退出 0。包装器有 DEP0190 提示。
- `node --permission --allow-fs-read=* -` 直接重放提取夹具，并按 SSH 包 tsconfig 使用 TypeScript Compiler API 的 noEmit 模式对两个变更 TS 文件取语法和语义诊断，均为 0。
- `node --import=data:… scripts/check-plugin-manifests.mjs` 在进程内执行快照、前轮反例及 SSH 处理器探针。未修改磁盘源码、清单或真实资料库，未连接 SSH 主机。
- 实施方报告最终清单单测 75/75、SSH 目录单测 3/3 通过。已核对 `plugins/ssh/test/directory.test.ts:248–317` 的预览、冲突、选择、入口权限和重试断言。本次未独立运行 Vitest、真实 HTTP 或持久化流程，也未运行全仓类型检查、格式化、lint、构建、打包或 E2E。实施方结果单独列示。无仍在执行的复审任务。
