# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task14.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task14.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report14.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\11-builtin-plugin-registry-and-format-baseline.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

- A11 逻辑部分。工作树 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a11-builtin-registry-and-boot-split`，基线 `8087068201d5e5eab9fe4d6e467f7732ccc20293`，追加提交 `309eb5c355f487ba59404b94e3717aa80c6a3b32`。
- `apps/engine/src/boot.ts` 从 979 LF 降至 388 LF（按两个提交的 Git blob 中换行符计）。新模块分别负责应用层插件装配、Vault 索引和监听、包快照和恢复、首页汇总、健康检查和事件日志、网关策略及宿主传输。保留原有 `BootOptions`、`RunningEngine` 和端点 API。保持 `onStop` 先隔离新工作、`defer` 逆序释放、`Vault.close()` 最后解锁。`VaultWatcher.start` 仍先订阅、缓冲，再将快照交给 `index.build`。
- 纯元数据同时从 contracts 根和 `@huhu/contracts/builtin-plugin-meta` 导出。10 个内置插件均保留 `vault-open`。新库只默认启用 Tasks、Notes、Automations、MCP。启用后仍需参与通知、调度、恢复、服务提供或关闭守卫的插件没有改成按需激活。内核、外部插件权限表、独立子进程及摘要信任逻辑没有改动。
- Engine 保持内置插件启动顺序、卡片顺序、备份嵌套锁序（Ledger → Safe → Mail）、验证顺序与按启用状态执行的健康检查。运行中的调度器和保险箱引用归本次启动所有。私有监听就绪后才启动外部插件。
- 工作台按每个 endpoint 创建 UI 登记表，同步登记命令、模块、卡片与设置页，保留离场检查、当前连接判定、后台连接、未读角标和 SSH 停用时可撤销授权的入口。Modern Web Guidance 的 search/retrieve 用于核对动态导入和异步协调。10 个字面量 `import()` 读取具名贡献或工厂，按插件与模块 id 查找，复用同一工厂创建的命令和组件状态。Safe 按需保活、SSH 与 HomeCLI 按标签保活，其余使用 LRU 策略声明。A13 执行保活策略，A14 切换真正的按需分包，本轮不宣称入口体积变化。
- 先单跑 HomeCLI 代表插件，4/4 通过后再推广。使用真实 5 个命令、首页卡片和设置页，配合测试通知源、角标和连接，覆盖并发首载合并、缺失模块报错与点击重试、加载中禁用和重启后丢弃迟到的成功及失败、逆序清理与注销后不再收取通知。补测释放抛错仍撤下界面与其余监听、卸载后旧回调不能影响重新登记。未连接真实账号。

## 离线清单核对

- 脚本在内存中读取实际 Engine、UI 和桌面配置导出，使用 CSS 检查器自身的前缀判定。无服务器、网络、插件激活、资料库、依赖预打包或构建输出。最初直接载入样式时 Vite CSS 后处理未初始化，随后遇到 xterm CommonJS 具名导出问题，现跳过纯样式模块并使用 xterm 自带 ESM 入口，CSS 独立实查。
- 首次完整比对发现 9 个能力漏列和 1 个无对应 UI 入口的命令。另有 8 个初看多列的能力经源码核实为内部直接处理函数（任务回执 1 项，HomeCLI 派遣 7 项）。用 TypeScript AST 提取实际 `api.defineCapability` 直接声明并与描述符合并，保留内部调用边界。
- Versioning 补 `git.history`、`sync.preview.file`。Tasks 补 `tasks.dispatch.summaries`。Notes 补 `wiki.activity`，仅移除清单中未登记为全局命令的 `notes.openDaily`，保留同名能力和页面日记操作。HomeCLI 补 `homecli.sessions.assignSpace`、`homecli.workspaces.local.gitHistory`、`homecli.machines.checkUpdate`、`homecli.machines.updateState`、`homecli.workspaces.gitHistory`。Safe 的 `safe.lock` 与实际命令一致。
- Electron `externalizeDeps.exclude` 与 CSS 检查均由元数据派生，包含 `@huhu/plugin-mcp`、`mail-`、`mcp-`，保留版本模块原有 `version-` 前缀。
- 负向夹具从真实数据逐例克隆后修改，校验函数返回 CLI 直接采用的退出码 1，并断言对应错误项。包括少 `git.history`、多 `notes.unknown`、少 `safe.lock`，缺 Tasks 模块、HomeCLI 设置页、SSH 卡片、Ledger 可选依赖，MCP 默认启用值和 Mail 激活方式漂移，缺 MCP 包、Mail 或 MCP 前缀。未在仓库清单上做破坏性试验。

## 改动文件

- `apps/desktop/electron.vite.config.ts`
- `apps/engine/src/boot-gateway.ts`
- `apps/engine/src/boot-health.ts`
- `apps/engine/src/boot-home-summary.ts`
- `apps/engine/src/boot-package-hooks.ts`
- `apps/engine/src/boot-transport.ts`
- `apps/engine/src/boot-vault.ts`
- `apps/engine/src/boot.ts`
- `apps/engine/src/builtin-engine-registry.ts`
- `apps/engine/test/engine.test.ts`
- `apps/engine/test/plugin-manifests.test.mjs`
- `packages/contracts/package.json`
- `packages/contracts/src/builtin-plugin-meta.ts`
- `packages/contracts/src/index.ts`
- `packages/workbench-app/src/builtin-ui-registry.ts`
- `packages/workbench-app/src/workbench.tsx`
- `packages/workbench-app/test/builtin-ui-lifecycle.test.tsx`
- `packages/workbench-app/test/builtin-ui-registry.test.ts`
- `plugins/homecli/huhu-plugin.json`
- `plugins/notes/huhu-plugin.json`
- `plugins/tasks/huhu-plugin.json`
- `plugins/versioning/huhu-plugin.json`
- `scripts/check-css-classes.mjs`
- `scripts/check-plugin-manifests.mjs`

## 验证记录

在上述工作树的提交内容上验证，Windows 11 Pro 10.0.26300、Node v24.21.0、pnpm 12.10.1、Vitest 3.2.7。设置 `TEMP` 和 `TMP` 均为 `D:\Document\code\huhu\temp\win-tmp`。所有 Node 检查、Vitest 均通过指定槽位串行执行，每次只传一个测试文件。下表按各文件最终运行计数，前期首轮、复跑和筛选不重复累计。

```powershell
$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
node "$slot\with-verify-slot.mjs" -- node scripts/check-plugin-manifests.mjs
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-classes.mjs
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run $file
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run $file --testTimeout=60000 --hookTimeout=30000
```

- `node scripts/check-plugin-manifests.mjs` 退出 0，10 个内置插件、659 项能力，零漂移。
- `node scripts/check-css-classes.mjs` 退出 0，项目 CSS 类 1742 个，历史例外 55 个。没有新增例外。
- 同样通过槽位对本次变更的 19 个 TS、TSX、MJS 文件运行 `node node_modules/oxfmt/bin/oxfmt --write <文件清单>` 与 `node node_modules/oxlint/bin/oxlint -c oxlint.json --format json <文件清单>`，退出 0，105 条规则，0 条诊断。未执行全仓格式化或全仓 lint。
- 以下“延长”仅指最后一条命令的超时参数，未改变仓库测试配置和平台跳过条件。

| 单文件路径 `$file` | 命令 | 最终结果 | 主要核对项 |
| --- | --- | --- | --- |
| `apps/desktop/test/workbench-vite-options.test.ts` | 默认 | 1 通过 | Vite 和 electron-vite 直接加载 Web 和桌面配置，未启动构建 |
| `apps/engine/test/plugin-manifests.test.mjs` | 默认 | 13 通过 | 真实数据通过，12 组负向夹具逐项报错 |
| `packages/workbench-app/test/builtin-ui-lifecycle.test.tsx` | 默认 | 6 通过 | HomeCLI 首载、失败重试、迟到结果、清理异常、撤销后重新注册 |
| `packages/workbench-app/test/builtin-ui-registry.test.ts` | 默认 | 1 通过 | 10 个插件逐一加载，与同步组件同一引用，核对 Mail 角标和 Safe 命令 |
| `packages/workbench-app/test/workbench-plugin-filter.test.tsx` | 默认 | 9 通过 | 桌面和 Web 首屏、重连、换库、权限和后台写入 |
| `packages/workbench-app/test/ledger-deletion-connection.test.tsx` | 默认 | 15 通过 | 连接重建、撤销、跨库与回执 |
| `packages/workbench-app/test/settings-pages.test.ts` | 默认 | 9 通过 | 设置页与全局命令 |
| `packages/kernel/test/plugin-manager.test.ts` | 默认 | 19 通过 | 启停选择、依赖顺序、回收和按需激活，未修改内核 |
| `apps/engine/test/boot-rollback.test.ts` | 延长 | 9 通过 | 监听、索引、内置与外部启动、授权、双失败、端口冲突、取消与锁释放 |
| `apps/engine/test/plugin-startup.test.ts` | 延长 | 6 通过 | 顺序、独立资料库、只读、写冲突、定时提醒、HTTP 与 MCP 发现 |
| `apps/engine/test/capability-catalog.test.ts` | 延长 | 5 通过 | SSH、Tasks、Web 授权、MCP 关闭与全部内置插件启动 |
| `apps/engine/test/knowledge-package.test.ts` | 延长 | 1 通过 | Web 知识包范围和快照失效 |
| `apps/engine/test/engine.test.ts` | 延长 | 45 通过，5 条件跳过 | 启动关闭、网关、事件、首页、备份恢复、重建及调度 |

### 首次失败与修复依据

- `plugin-startup.test.ts` 首轮默认 5 秒超时，出现清理与后续断言连锁失败（6 例失败，含 ENOENT、EPERM 和提醒用例）。本机新建两个资料库的用例在成功复测时也耗时 10.12 秒。仅在命令行放宽此组引擎用例的测试和钩子超时，未改启动测试或断言，复测 6/6。`boot-rollback.test.ts` 默认参数与延长参数均为 9/9。
- `engine.test.ts` 首轮 44 通过、1 失败、5 跳过。`ACC-SY-08` 旧断言要求保险箱替换后旧密文仍在来源目录，和 A05 `collectReplaced` 发布后回收已替换密文冲突。为核对本次拆出的快照选择逻辑，测试单独放入一份清单未引用的密文，精确断言来源文件集合、额外密文内容不变、恢复目录仅含新版本及清单和密钥环。保留并发等待发布、哈希、解锁回读、丢件拒绝等断言。未修改 Safe 生产代码。先用延长命令增加 `-t ACC-SY-08` 单独复测，1 通过，49 个未选中，再完整复跑该文件。
- 最终 13 个文件全部返回 0，合计 139 通过、0 失败、5 条件跳过。引擎文件复跑耗时 281.09 秒，修订后的 `ACC-SY-08` 在整文件中也通过。
- 跳过 5 例均来自 `engine.test.ts` 已有的条件，Windows 不跑子进程 SIGTERM，没有该测试指定的真实 `HUHU_HOMECLI_HC_BIN` 时跳过真实 Core shell、ACC-AG-10，B04a/B07 和终端 WebSocket 还要求非 Windows。由 Lead 在满足条件的平台补验。
- 非阻断提示包括槽位包装器子进程的 Node DEP0190 和 Vitest workspace 配置弃用告警。

## 资源、收尾和边界

- 每次启动前和运行期间检查 Windows 可用物理内存与实际卷。抽查可用内存约 33–35 GiB，C 盘空余约 42.8 GiB（使用约 82%），D 盘约 247.8 GiB（使用约 73.4%）。NTFS 无可用的 inode 使用率。未加开 worktree、子代理或独立服务。
- 首轮超时后有 3 个临时测试资料库留在 `D:\Document\code\huhu\temp\win-tmp\` 下。自动审批拒绝清理这些目录与其文件（`blocked by policy`），保留原状。`huhu-plugin-startup-SCqF3D` 为 213305 字节、`huhu-plugin-startup-MPoXaK` 为 208637 字节、`huhu-plugin-startup-xjZZcg` 为 214071 字节，共 636013 字节。均在工作树外，未纳入提交。
- 提交树 `0a8831cfa7e937b70c6028098450251c7b6780b0` 与已检查的暂存树完全一致，24 个文件。`git diff --cached --check`、提交后 `git diff --check HEAD^ HEAD` 和 `git diff --check` 通过。`git status --short` 无输出，没有在执行的验证，复核未发现本工作树遗留的 Vitest 进程。
- 只交付 A11 逻辑部分。没有修改 `.oxfmtrc.json`，没有执行 `pnpm format`，没有提交全仓重排或口径 S 基线。未推送、合并或修改由 Lead 维护的业务票据。

## 待 Lead 执行（本轮未运行）

1. 独立复审本提交，整合 Wave 1 后由 Lead 串行执行 120 列纯格式提交、`pnpm format:check` 并立即生成口径 S 的全仓 LF 基线。
2. 按整合门禁复跑 `node scripts/check-plugin-manifests.mjs` 和 `node scripts/check-css-classes.mjs`，串行执行 `pnpm typecheck`、`pnpm lint`、`pnpm knip`、`pnpm build`，确认桌面端打入 MCP，检查共享样式与编辑器冲突。全量测试、全量 E2E、打包与制品检查仅在最终验收按计划执行。全仓检查、E2E、构建等重负载开始前复测可用物理内存至少 20 GiB。
3. 关联 E2E 按 `pnpm e2e tests/e2e/workflows/<文件> -g '<用例名>'` 逐项执行，Playwright 单 worker，浏览器无头，Windows Electron 使用隔离桌面或 CI。

| `tests/e2e/workflows/` 下文件 | 用例名 |
| --- | --- |
| `plugin-cold-start.spec.ts` | 旅程 1 · 全新 Vault 双端首屏、后台调度与 CLI 和公开 MCP 目录，全关后恢复 |
| `plugin-center-layout.spec.ts` | 插件选择同步更新功能栏与快捷操作，旧菜单项失效且重新启用后顺序不变 |
| `gateway-availability.spec.ts` | 新库默认启用管理插件并可检查内置能力，按键往返所属插件 |
| `gateway-availability.spec.ts` | 停用 MCP 后状态栏进入插件中心，网关只提供 CLI、服务端和桌面宿主 |
| `u03-home.spec.ts` | U03 快捷新建逐项展开、中途关闭和记账取消 |
| `automation-mail-chain.spec.ts` | MailPlan：邮件设置和自动化中心管理同一账户的周期同步计划 |
| `ux-system-settings.spec.ts` | UX05 Electron 外观实时预览、保存回滚和撤销，数据包一次选择即导出 |
| `versioning-ux11.spec.ts` | U14 资料库 Git 与同步共用只读图谱，沿双父切文件和快速返回均不改引用、索引或工作树 |
| `workbench-pages.spec.ts` | UX06 / TW8 AT-A14：任务身份、待处理问题与通知清除保留原任务和投递 |

## Lead 验收
