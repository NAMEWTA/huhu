# APPROVE

A09 终审通过。上一轮 M3、M1 与 N1/N2 的剩余问题均已关闭。本轮增量未发现新的阻断项、重大问题或指定能力回退。Windows 结论限于下述启动方式、输入和可观测副作用。

## 审查对象与范围

- 工树 `temp/skills-hub/worktree/wt-slot-1`，分支 `feat/a09-mcp-stderr-policy-reauth`，工作区干净。复核区间 `2ca3e02b45a9b2d5e3434ef624379726a544f8ee..5c19896133c8aa3d34354a56b18e75524aaf9f0f`。起点为两端的共同祖先，终点树为 `b74e8f5a2b9c5661392bff6ce3cd241ad2621925`。
- 对照 `task03.md`、`report02.md`、`../t1gn/report12.md`、`../t1gn/report13.md`。下文行号均指终点提交。引擎文件相对 `plugins/mcp/src/engine/`，测试文件相对 `plugins/mcp/test/`。
- `2e0b5d68b` 修改 `credentials.ts`、`runtime.ts`、`store.ts` 与 `mcp-sources.test.ts`。`5c1989613` 修改 `windows-command.ts`、`mcp-sources.test.ts` 与 `stdio.test.ts`。合计 6 个授权文件，新增 282 行、删除 41 行。排除这六个路径后 `git diff --quiet` 退出 0。

## 规格复核

### M3 · 隔离行凭据保护 · Blocker 已关闭

1. `store.ts:49–82` 逐行解析，要求 ID 去空白后非空且与持久化命名空间登记值严格相等。缺失、空串、纯空白、错配或配置损坏的行被隔离。即使 ID 或传输配置失效，仍独立解析 `authentication` 和 `credentialEnvironment` 两个绑定，将有效引用加入保护集合。正常写回按原位置保留坏行，见 `store.ts:85–114`。
2. `credentials.ts:152–165` 仅在隔离数为零时清理孤立定义，并带入来源文件版本。在有凭据宿主且可写时，隔离不阻断 `owner.recover()`。核对 `packages/kernel/src/credentials/module-credentials.ts:375–405,449–469`，删除提交前执行守卫，恢复保留已提交或仍被固定的材料。
3. 解绑、替换和导入清理均经 `discard`，见 `index.ts:158–181,199–200,299,328,388–402`、`import.ts:288–296`。`credentials.ts:136–149` 在实际删除提交前重读来源，校验传入的版本并拒绝删除隔离行引用。即使隔离行已无法辨认任何绑定，启动时仍暂停整批孤立定义清理。
4. `mcp-sources.test.ts:82–121,781–796,1395–1472` 使用真实 Vault、ModuleCredentials、测试用本地凭据保护和回环认证服务。5 组损坏分别为 ID 为空、纯空白、缺失、错配、错配并伴随其他字段损坏。断言重开后定义完整、健康来源能认证和改名、写回保留坏行、修复重开后原账户能认证。另一个组合用例验证 3 个行为，分别为隔离时保留孤立定义、显式解绑时保留坏行共用的引用、移除坏行重开后恢复清理。这里的 5+3 是 5 组参数及 3 个行为，替换和导入路径由共用守卫及调用链静态核实。

### M1 · 精确资源与模板重叠时撤权 · Major 已关闭

- `runtime.ts:51–58,721–745` 在发现等待期和调用前共用 `resourceEntry`，精确资源优先，多个匹配模板报歧义。首次检查固定资源种类与上游标识，优先读取该来源缓存，重启无缓存时从持久化选择还原候选。后续检查要求同一项仍被选中，发现后重新选择的结果也必须与原项一致。
- `index.ts:369`、`runtime.ts:445–520` 在策略变化时重查各自的等待请求。撤权终止该请求，恢复授权不会复活旧请求，共用发现可继续。发送和交付仍经过 `routing.ts:94–100,139–188` 的策略校验。
- `mcp-sources.test.ts:1562–1592,1612–1641` 让精确项 `fixture://note/1` 和模板 `fixture://note/{id}` 同时发布。挂起发现，另起请求读取 note/2，仅撤下再恢复精确项。放行前在 1 秒内断言原请求以 `CAPABILITY_NOT_EXPOSED`、`not-exposed` 和对应来源 ID 结束，读取日志为空。放行后仅 note/2 读取一次且结果正确，监听数从 2 降至 1 再归零。夹具先检查来源再挂起新连接，进程重启无缓存分支由代码核实。

## 规范与测试复核

### N1/N2 · Windows 批处理与字面参数 · 已关闭

- 对照 `plugins/homecli/src/engine/codex-dispatch-helper.cjs:661–682` 的 `historyInvocation`，`windows-command.ts:5–32` 对已解析路径及每个参数分别加引号，内嵌引号成对，仅在内嵌或结束引号前加倍反斜杠串，百分号用 `%%cd:~,%` 隔开。系统目录的 `cmd.exe` 使用 `/d /s /e:on /v:off /c` 与逐字传参。批处理路径拒绝字面引号，路径及参数拒绝 NUL、CR、LF、Ctrl-Z。编码前估算和编码后含解释器、开关的整行均检查 8191 字符上限。
- `windows-command.ts:35–51` 显式指定但找不到的 .cmd、.bat 抛出输入错误，原生 .exe、.com 仍直接启动。`stdio.ts:50–62` 保持 `shell: false` 和隐藏窗口。`stdio.test.ts:65–72` 核对两种缺失脚本均未调用 spawn。`mcp-sources.test.ts:1523–1560` 覆盖四种终止字符、编码前后超长、未启动标记、相对工作目录、退出诊断和进程清理。
- `mcp-sources.test.ts:1474–1521` 保留首个失败用例的 8 项参数与严格断言，另加 16 项，包括空参数、引号、反斜杠、环境变量形式、元字符及中文。经创建、许可和检查，子程序回写 `process.argv.slice(2)`。断言数组逐项同值同序、退出码 0、无意外标记文件，夹具根目录除记录文件外无新增项。

| 实施者 Windows 实测 | 原参数 | 新增参数 | 意外新增文件 | 退出码 |
| --- | ---: | ---: | ---: | ---: |
| 通用 .cmd | 8/8 | 16/16 | 0 | 0 |
| 通用 .bat | 8/8 | 16/16 | 0 | 0 |
| npm 风格 .cmd 夹具 | 8/8 | 16/16 | 0 | 0 |
| 原生 node.exe | 8/8 | 16/16 | 0 | 0 |

`report13.md` 对边界的描述与实现及断言一致。所测普通 %* 转发和模拟 npm 复合命令行均无注入迹象，原生 Node 提供对照。结论不延伸到第三方脚本自行去引号、开启延迟展开、通过 call 或新解释器重新执行参数、下游采用其他解析规则等行为，也不据目录断言推断系统范围内无任何副作用。

## 指定回退检查

| 项目 | 终点复核结果 |
| --- | --- |
| B1 | `diagnostics.ts:8–40,63–87`、`transport.ts:31–35`、`store.ts:9–10,55–60` 保留敏感选项识别、拒绝和回读隔离。 |
| M2 | `index.ts:146–147,183`、`oauth.ts:60,105–144`、`oauth-network.ts:5–15`、`network.ts:35–60,101–115`、`credentials.ts:222` 保留实时入口、逐跳及刷新校验。 |
| M4 | `plugins/mcp/src/ui/McpSourcesPanel.tsx:94–105,162–199` 保留预览失效和最新修订、指纹、授权状态检查。 |
| M5 | `stdio.ts:127–132`、`diagnostics.ts:56–62` 保留 EOF 判定与未完整末行裁切。 |
| m1 | `runtime.ts:282–283,339–344` 重连和刷新仍按最新来源及执行许可判定。 |
| A22 | `index.ts:25`、`import.ts:335–345` 可移植导出顶层仍只有 format、sources，单项只有 namespace、transport。 |
| 工作台扩展点 | `packages/workbench-app/src/workbench.tsx:271–275` 与 `packages/workbench/src/contributions.ts:148–156,179–185,204–225` 的注册、替换、注销与可见性逻辑未改。 |
| 默认权限 | `packages/contracts/src/mcp-routing.ts:191–220`、`index.ts:53–67,267–269` 保持管理能力默认不开放，高风险能力单独开放，未放宽执行许可。 |

## 验证记录与限制

- 本轮在 Windows PowerShell 使用 `git status --short --branch`、`git rev-parse`、`git merge-base`、`git diff`、`git show` 和 `git grep` 只读复核。增量与 `045345f79..5c1989613` 整体差异的 `git diff --check` 均退出 0。未修改被审工树，未提交、合并或派发子 Agent。
- 首次失败保留在 `../t1gn/report12.md`。加入回归后来源测试最初 40 通过、6 失败，M3/M1 返修后 46 通过、1 失败。剩余 Windows 用例实收 7/8，出现截断及意外标记文件。追加修复后原断言保留。
- `../t1gn/report13.md` 记录终点同内容的 Windows 11 Pro 10.0.26300、Node 24.21.0、pnpm 12.10.1、Vitest 3.2.7 实测。经验证锁串行执行 `pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个文件>`，`mcp-sources.test.ts` 52、`stdio.test.ts` 12、`mcp-routing.test.ts` 18，合计 82 通过，失败、跳过、仍在执行均为 0。
- 上述实机结果来自实施者回执。本轮独立核对差异、调用链与测试断言，未重跑单测，未运行 E2E、全量套件、构建、打包、类型检查或全仓静态检查。结论仅覆盖指定增量及回退清单。

## Lead 验收

- 2026-12-23：采纳 `APPROVE` 结论（B1、M1–M5、m1、N1/N2 Windows 批处理零注入与字面 argv 透传全部闭环，A22 可移植导出契约与默认权限红线无回退）。执行 `feat/a09-mcp-stderr-policy-reauth`（`5c19896133c8aa3d34354a56b18e75524aaf9f0f`）双亲合并入 `feat/workbench-delivery-integration`。
