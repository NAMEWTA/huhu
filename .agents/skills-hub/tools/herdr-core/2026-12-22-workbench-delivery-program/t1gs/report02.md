# REQUEST_CHANGES

A09 第 2 轮独立复审 · t1gs · 2026-12-23

**仍有两处影响交付的行为。** 隔离来源丢失有效 ID 时，插件重新启用可能删除仍被该行引用的凭据。冷发现期间，若同一 URI 同时有精确资源和模板，撤下精确资源再恢复，旧请求仍可继续。两项均有直接代码依据，本轮未在实际资料库或进程中触发。

## 复审范围

- 被审工树 `temp/skills-hub/worktree/wt-slot-1`，分支 `feat/a09-mcp-stderr-policy-reauth`，HEAD `2ca3e02b45a9b2d5e3434ef624379726a544f8ee`，树 `4a83682b50e8138711ccefc69a54d9ddbd4aef3e`。开始时被审工树干净，主检出 `main` 领先远端 1 个提交，已有未跟踪的交付目录。
- 增量 `e14f68ad07223437eb5193d09838806d1084cc1b..2ca3e02b45a9b2d5e3434ef624379726a544f8ee`，前者是目标的直接父提交。另核对 `045345f799c83da3c02671b7eaccbef58eac4e27..2ca3e02b45a9b2d5e3434ef624379726a544f8ee` 的完整范围。
- 对照 `task02.md`、`report01.md`、`../t1gn/report11.md`、A09 票据和 B10/M03 验收条件。下文行号均指目标提交。按任务书复核 9 项，前轮小写 n1 的手册标签由 Lead 在 A24 跟进，未计入返修结论。

## 规格

### Blocker · M3 隔离行的凭据可能被错误清理

**证据**　`packages/contracts/src/mcp-routing.ts:5,43–53`、`plugins/mcp/src/engine/store.ts:48–73`、`plugins/mcp/src/engine/index.ts:199–200`、`plugins/mcp/src/engine/credentials.ts:114–130,136–159`、`packages/kernel/src/credentials/module-credentials.ts:375–390,449–469`。

1. 一个已绑定凭据的来源，凭据定义保存原 sourceId，配置保存实体引用。若外部编辑仅把来源的 sourceId 损坏为空字符串，契约的最小长度检查会隔离这行，原凭据引用仍在磁盘上。
2. store 第 70 行只检查字符串类型，空串也进入 rejectedIds。仅有这一条坏行时，集合大小与 rejectedCount 都是 1。插件启动时 reconcile 因此认为归属已知，且仅从正常行收集引用。
3. 原凭据定义的非空 sourceId 不在该集合，实体引用也不在正常行，故进入 discard。owner.delete 在版本匹配时移除定义并回收材料。即使之后修复来源 ID，也可能需要重新绑定。空串和缺失字段在这里产生相反的清理结果。

**修复与验收**　归属不可信时暂停孤立凭据删除，保留恢复流程。隔离行仍能提取的凭据引用也应受保护，不能仅以 ID 数量推断归属。用测试凭据宿主覆盖已绑定来源 ID 为空、缺失及与定义不一致的情况，重开后检查凭据未被删、正常来源仍可写、修正坏行后能读回原绑定。`plugins/mcp/test/mcp-sources.test.ts:1339–1393` 的坏行保留有效 ID，且 fixture 没有凭据宿主，无法覆盖这条删除链。

### Major · M1 资源与模板重叠时，发现期撤权没有使旧请求失效

**证据**　`plugins/mcp/src/engine/runtime.ts:421–439,450–478,498–510,712–730`、`plugins/mcp/src/engine/catalog.ts:99–113`、`plugins/mcp/src/engine/routing.ts:94–100`、`plugins/mcp/src/engine/index.ts:228–255,359–370`。

- 现有夹具 `tests/fixtures/mcp-stdio.cjs:6,56–64` 同时提供精确资源 `fixture://note/1` 和模板 `fixture://note/{id}`。`plugins/mcp/test/mcp-sources.test.ts:734–747,766–778` 已证明两者可同时开放，且撤下精确项后即使模板还开放，读该精确 URI 也应被拒绝。
- 沿用临时检查得到的 ready 目录，开启发布后让首次读取停在新连接的目录发现阶段。只撤下精确项，保留模板。第 717 行用 some 判断是否还有任一匹配项，模板仍匹配，所以第 469 行不会取消等待。发现完成后的第 724–729 行却优先选择精确项，两处判断粒度不同。
- 保持撤下时，旧请求要等到发现结束才拒绝。若在发现完成前恢复精确项，旧请求未记录撤权，最终复核看到恢复后的开放状态，仍可发送读取。这里没有推断持续撤权后还能通过最终检查。

**修复与验收**　让等待期间的撤权判断与最终路由使用一致的条目身份和精确优先规则。利用已有重叠夹具，挂起发现、撤下精确项、恢复开放，断言放行前原请求已按 not-exposed 结束，放行后原 URI 的 read 日志为零，同源另一项仍可完成。当前 `plugins/mcp/test/mcp-sources.test.ts:1420–1497` 的挂起场景只发工具调用。

### 已核实的修复

| 前轮项 | 复审结论与依据 |
| --- | --- |
| B1 | **指定反例已关闭。** `plugins/mcp/src/engine/diagnostics.ts:8–40,63–87` 按完整选项名拆分驼峰、连字符和下划线，提取等号值或独立后项。创建与修改经 `index.ts:268,288` 和 `transport.ts:31–35`，导入经 `import.ts:84–86`，回读经 `store.ts:9,53–59`。三种指定驼峰参数都进入敏感分支。拒绝及回读断言见 `plugins/mcp/test/mcp-sources.test.ts:1339–1393`，独立回显见 `plugins/mcp/test/stdio.test.ts:110–116`，真实环境值与复制分别见 `mcp-sources.test.ts:1247–1266` 和 `mcp-sources-panel.test.ts:279–285,357–362`。 |
| M3 | **误杀和整表失败已修，凭据清理未关闭。** `--sort-key=name`、`--primary-key` 不再按裸 key 处理。逐行解析、仅暴露隔离数、按 ID 拒读、正常写入后回填原坏行见 `plugins/mcp/src/engine/store.ts:48–80,89–104` 和 `plugins/mcp/src/ui/McpSourcesPanel.tsx:408`。 |
| M1 | **工具场景已修，资源场景未关闭。** `plugins/mcp/src/engine/runtime.ts:450–511,733–770` 在发起发现前登记独立等待，取消不终止共用发现。普通会话发送后中止使用同一 requestId 关联审计，见 `routing.ts:165–188`。两阶段 finally 移除各自的计时器和监听。仅 taskActive 回调时仍按 50 ms 轮询。真实夹具断言见 `plugins/mcp/test/mcp-sources.test.ts:1459–1509`，含发现前后发送次数、另一请求、监听余量与关联号。 |
| M2 | **已关闭。** `plugins/mcp/src/engine/index.ts:146–147,183` 传入实时入口函数，`oauth.ts:60,105–113,131,144`、`oauth-network.ts:5–15` 和 `credentials.ts:217` 覆盖初始地址、发现、元数据、注册、授权页、兑换与刷新。`network.ts:35–48,53–76,101–115` 每跳及发送前重验，拒绝域名返回的 IPv4 映射 IPv6，使用已核验地址连接。不同端口合法回环仍可访问。见 `plugins/mcp/test/network.test.ts:42–152`、`mcp-sources.test.ts:1281–1337`。 |
| M4 | **已关闭。** `plugins/mcp/src/ui/McpSourcesPanel.tsx:67–70,94–105,124–140,162–199` 在更新或删除时推进预览版本，刷新后直接检查查询状态及最新来源，同时比较修订、指纹、已授权指纹和许可状态，使用最新配置开框。见 `plugins/mcp/test/mcp-sources-panel.test.ts:225–260,362–371`。单独改变已授权指纹的分支有代码检查，参数化测试未单列。 |
| M5 | **已关闭。** `plugins/mcp/src/engine/stdio.ts:64–91,127–132` 对已启动子进程读取 stderr 的 readableEnded。`diagnostics.ts:50–62,88–95` 在未到 EOF 或溢出时先按最后一个换行字节裁切，再解码，截断标志保留。正常 EOF 可保留完整末行。`plugins/mcp/test/stdio.test.ts:110–128` 分别验证正常结束、异常输出、排空超时与主动关闭。 |
| m1 | **已关闭。** `plugins/mcp/src/engine/runtime.ts:270–277,330–335` 核对启停、指纹和执行许可后，重连及刷新均使用最新来源。`plugins/mcp/test/mcp-sources.test.ts:1511–1527` 核实改名不重启、掉线后无需新调用即增加一次启动并恢复 ready。 |

## 规范与测试

### N1 · 批处理启动已恢复，特殊字符验证有限

`plugins/mcp/src/engine/windows-command.ts:6–32`、`stdio.ts:23–32,50–62,127–159`。相对 cwd 先解析为绝对基准，带路径的命令仅按该基准解析，裸命令再查 PATH。绝对目录作为 resolve 的后一个绝对分量，不会把相对 cwd 拼接两次。只有已解析且确认为文件的 cmd/bat 使用系统 cmd.exe，带 `/d /v:off /s /c`，拒绝换行。普通可执行文件直启，保持 shell 关闭、隐藏窗口，Windows 清理仍检查当前子进程 PID 和退出状态，POSIX 组信号路径未改。

命令和参数的元字符处理与已安装的 `cross-spawn@7.0.6/lib/util/escape.js` 对照一致，含空格、&、引号、%、^、尾随反斜杠和 npm shim 二次转义。未从差异确认命令注入或重复拼接。`plugins/mcp/test/mcp-sources.test.ts:1395–1418` 覆盖绝对 cmd、相对 cwd 下的 bat、空格、含 & 的日志路径、退出码、脱敏和后代退出。未逐项回读引号、%、^ 或 shim 的真实 argv，不能将静态核对外推为所有脚本的实机保证。前轮关于 PID 瞬间复用的证据限制仍在。

### N2 · Major · 原有断言已加强，关键失败路径仍有缺口

- 新增 `plugins/mcp/test/fixtures/held-stdio.cjs:4–17` 延迟真实响应，结合进程日志和等待标记区分发送前后。`plugins/mcp/test/mcp-routing.test.ts:246–259` 将宽泛拒绝改为指定原因。`plugins/mcp/test/network.test.ts:61–152` 检查 GET/HEAD 四跳和第五跳、实际连接地址与 Host、逐跳 DNS 改变、映射地址和自连访问次数，私网实测受网卡条件控制。OAuth 固定端口复用、跨主体拒绝、回调零访问和单次兑换见 `plugins/mcp/test/mcp-sources.test.ts:1281–1337`。
- `tests/e2e/workflows/mcp-aggregation.spec.ts:144–163,673–674,700–724,1087–1111` 增加 SSH 停用后撤销并回读、181 个工具的总行数与实际渲染窗口、滚动和 Home/End 焦点、重授后回读新修订及指纹并重查诊断。未见删去原业务断言或放宽通过条件。
- 两处尚未覆盖的关键场景是 M3 的带凭据坏行重开和 M1 的精确资源与模板重叠撤权。建议按上文补充。Windows 特殊字符宜再通过只记录 argv 的夹具比对原值。未运行的 E2E 不能计为本轮实测通过。

### 范围与前轮通过项

- 增量 20 个文件，新增 764 行、删除 122 行，其中插件内 19 个，另 1 个为指定 E2E。完整差异共 37 个文件，新增 2402 行、删除 709 行，插件外仍仅前轮 4 个工作台文件与 6 个流程 spec。没有新增依赖、锁文件或公共文档变更。
- A22 入口 `plugins/mcp/src/engine/index.ts:25` 和 `import.ts:335–345` 仍逐项新建仅有 namespace、transport 的记录，顶层仅 format 和 sources。工作台 `packages/workbench-app/src/workbench.tsx:21,271–275` 与 `packages/workbench/src/contributions.ts:148–156,179–185,204–225` 的注册、替换、注销及可见性均未改动。
- `packages/contracts/src/mcp-routing.ts:191–220` 和 `plugins/mcp/src/engine/index.ts:53–67,267–269` 仍默认不开放管理能力，新来源停用。许可绑定、配置代次与条件推进见 `store.ts:83–86,114–156` 及 `index.ts:283–300,334–346`。上述红线未见回退，不能据此判定整个交付零回退。

## 验证与交接

Windows / PowerShell，独立只读复审。已按目标提交执行 `git status --short --branch`、`git -C <工树> rev-parse`、`merge-base`、`diff`、`git show` 及调用方检索。增量、完整范围的 `git diff --check` 均退出 0。未改写源码、测试或项目文档，未提交、合并或派发。

规格轴有 1 项 Blocker、1 项 Major。规范与测试轴有 1 项 Major，对应两处遗漏的回归验证。前轮 B1、M2、M4、M5、m1 和 N1 的指定修复已核实，M1、M3、N2 未完全关闭。

本轮未运行单测、E2E、类型检查、构建、打包、桌面或真实凭据宿主验证，无本轮测试失败、跳过或在跑记录。返修回执所列 122 项通过属于实施者记录。建议 Lead 在修正上述两处行为后复审，并由隔离桌面或 CI 串行执行 UX14、P3、A09。

## Lead 验收

- 2026-12-23：认可全部复审意见（前轮 B1、M2、M4、M5、m1、N1 已确认关闭；仅余 2 处新增边界：隔离行凭据保护与资源/模板重叠发现期撤权，以及 Windows 特殊字符 argv 实测补强）。已通过 `t1gn/task12.md` 派发精准收口修复。
