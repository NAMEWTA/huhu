# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- 任务 — `t1gn/task15.md`，A11 返修
- 审查依据 — `t1gm/report14.md` 的 B1、B2、B3
- 回执 — `t1gn/report15.md`
- 工作树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`
- 分支 — `feat/a11-builtin-registry-and-boot-split`
- 基线 — `309eb5c355f487ba59404b94e3717aa80c6a3b32`
- 追加提交 — `82e6c4320fbef02ee5abc9ac49836d8b9409b4e0`
- 结果 — done，三项均已修复并定向复验，待独立复审与 Lead 验收。

## 逐项修复与证据

### B1 硬依赖

`BuiltinPluginMeta.dependsOn` 对 10 个内置插件均为 `[]`。脚本将清单省略的硬依赖按契约归一为空数组，逐项比对元数据并校验依赖图。共用的纯函数 `builtinDependencyOrder` 按依赖先行排序，拒绝未知目标、自依赖与循环，错误中列明目标或环路径。`optionalDeps` 仍独立比对，Tasks 与 HomeCLI 的相互可选依赖不构成硬依赖环。元数据文件保持零导入。

在真实清单的内存副本中分别给 Tasks 增加 `nonexistent`、`tasks`、`safe`，并构造 `tasks -> homecli -> tasks` 环。四例均断言返回 1，逐项命中未知目标、自依赖、额外硬依赖和环路径的诊断。

### B2 私有能力源码提取

用 TypeScript AST 和插件引擎源文件内的符号绑定解析属性名及静态值。覆盖标识符、字符串键、无插值模板、计算键、属性简写、常量遮蔽及相对导入别名。已由登记表计数的描述符绑定单独识别，含 Notes 绑定函数、Safe 和 Mail 的描述符展开、SSH 返回的双项绑定。没有激活插件、执行处理器或发射编译产物。

直接将 HomeCLI 真实源码中的 `name: "homecli.workspaces.targets"` 在内存改成字符串键和模板计算键。两次均提取 7 项，原清单通过，删除目标后均返回 1 并仅报告 `homecli.capabilities: missing homecli.workspaces.targets`。动态函数、插值模板、未知键、可能覆盖名称的展开和未知注册工厂都中止提取，错误精确到 `plugins/tasks/src/engine/fixture.ts:3`。新增不能静态识别的私有注册须先扩展提取器，不能静默放行。

### B3 工作台依赖顺序

`BuiltinUiModuleEntry` 从内置元数据读取硬依赖。激活前先验证所选依赖图，连接按拓扑顺序建立，停用和注销按实际激活逆序释放。前置插件未获启用或连接失败时，依赖者不启动、不显示，不擅自扩大宿主选择。撤下前置连接会级联释放依赖者、丢弃迟到加载结果，替换后只恢复宿主仍选择的条目。单个释放器抛错时继续执行其余清理并汇总错误。

测试刻意先登记 `dependent`，再登记 `homecli`。实测启动为 HomeCLI → dependent，停用、进入 pending、调用注销器或 `removePlugin` 均按 dependent → HomeCLI 释放。释放器抛错后再次派发消息，两个监听器均未再收到事件。另验三层依赖、重登记、旧注销器、禁用和连接失败、未知依赖与环拒绝。使用测试事件源，未连接真实账号。已按 Modern Web Guidance 查询前端依赖协调，保留同步工作台启动。

## 首轮失败及复测

- 修复前的定向复现中，清单测试 13 通过、12 失败。4 组硬依赖变异错误返回 0，HomeCLI 两种等价键写法只提取 6 项，局部常量遗漏，5 种动态写法未抛错。UI 生命周期 5 通过、7 失败，实际先启动 dependent，错误图未拒绝，前置条件不满足仍启动。
- 第一轮修复后清单 25/25、生命周期 12/12。再增加跨文件常量和三层依赖替换用例，下表为最后一次串行实测，不累计此前运行。

## 最终验证

Windows 11 Pro，Node v24.21.0，Vitest 3.2.7。工作树差异与最终提交树 `c7e78aceb77d2bd7943c0b625b265128401ab133` 一致。所有验证经共享槽位逐项执行，每次 Vitest 只传一个文件，使用默认超时。

```powershell
$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
node "$slot\with-verify-slot.mjs" -- node scripts/check-plugin-manifests.mjs
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-classes.mjs
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run $file
```

| 检查或单文件 `$file` | 结果 |
| --- | --- |
| `node scripts/check-plugin-manifests.mjs` | 退出 0，10 插件、659 项能力，零漂移 |
| `node scripts/check-css-classes.mjs` | 退出 0，1742 个项目 CSS 类、55 个既有例外 |
| `apps/engine/test/plugin-manifests.test.mjs` | 26 通过，退出 0 |
| `packages/workbench-app/test/builtin-ui-lifecycle.test.tsx` | 13 通过，退出 0 |
| `packages/workbench-app/test/builtin-ui-registry.test.ts` | 1 通过，退出 0 |
| `packages/workbench-app/test/workbench-plugin-filter.test.tsx` | 9 通过，退出 0 |

合计 4 文件、49 通过、0 失败、0 跳过。另通过同一槽位仅对下列 5 个文件运行 `node node_modules/oxfmt/bin/oxfmt --write <文件列表>` 和 `node node_modules/oxlint/bin/oxlint -c oxlint.json --format json <文件列表>`，均退出 0，105 条规则、0 条诊断。保留 Node 槽位包装器 DEP0190 和 Vitest workspace 弃用告警。

## 改动与收尾

- `apps/engine/test/plugin-manifests.test.mjs`
- `packages/contracts/src/builtin-plugin-meta.ts`
- `packages/workbench-app/src/builtin-ui-registry.ts`
- `packages/workbench-app/test/builtin-ui-lifecycle.test.tsx`
- `scripts/check-plugin-manifests.mjs`

- 提交前核对暂存清单，`git diff --cached --check`、`git diff --check HEAD^ HEAD` 和 `git diff --check` 均通过，提交后 `git status --short` 无输出。未推送。
- 每次验证前与运行期间复查资源。抽查可用物理内存约 32.9–34.1 GiB，C 盘可用约 42.8 GiB、使用 82%，D 盘约 247.8 GiB、使用 73.4%，NTFS 无 inode 使用率。没有仍在执行的本轮验证或遗留 Vitest 进程。
- 仅本轮逻辑返修。未改 `.oxfmtrc.json`、内核、权限表、引擎启动流程或插件清单。未跑全仓格式化、构建、类型检查、全仓 lint、knip、完整套件、打包或 E2E。独立 120 列格式提交、整合门禁和 `t1gn/report14.md` 所列 E2E 仍由 Lead 执行。建议优先复验 `tests/e2e/workflows/plugin-cold-start.spec.ts` 的「旅程 1 · 全新 Vault 双端首屏、后台调度与 CLI 和公开 MCP 目录，全关后恢复」和 `tests/e2e/workflows/plugin-center-layout.spec.ts` 的「插件选择同步更新功能栏与快捷操作，旧菜单项失效且重新启用后顺序不变」。

## Lead 验收
