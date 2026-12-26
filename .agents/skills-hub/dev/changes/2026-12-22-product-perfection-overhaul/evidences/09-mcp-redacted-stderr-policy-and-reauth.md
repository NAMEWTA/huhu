# 09 MCP 脱敏 stderr、按源网络策略、配置指纹重授与三页签精修 — 交付证据

## 交付范围与提交链

- **工树与分支**：`temp/skills-hub/worktree/wt-slot-1`，分支 `feat/a09-mcp-stderr-policy-reauth`（直接父分支 `feat/workbench-delivery-integration`，基线 `045345f799c83da3c02671b7eaccbef58eac4e27`）。
- **分支提交演进**：
  - `e14f68ad0`：首轮实施（`diagnostics.ts` 脱敏、`network.ts` 按源网络/逐跳校验、`store.ts`/`runtime.ts`/`routing.ts` 指纹重授与在途中断、`oauth.ts` 取消重登与粘贴回调、`exportPortableMcpSources` 白名单导出、三页签 UI 与 150+ 虚拟目录、`GatewayGrantPanelContribution` 扩展点解耦 `SshHostGrants`）。
  - `2ca3e02b4`：第 1 轮返修（修复 B1 驼峰明文参数漏检、M1 发现期撤权、M2 OAuth 自连检查、M3 普通参数 `--sort-key`/`--primary-key` 误杀与逐行隔离、M4 预览并发竞态、M5 非 EOF 残行裁切、m1 在线改名重连最新来源、N1/N2 Windows `.cmd`/`.bat` 启动器与补测）。
  - `2e0b5d68b`：第 2 轮收口（修复 M3 隔离行凭据保护、M1 精确资源与模板重叠发现期撤权，并保留 Windows 批处理特殊字符实测首个失败证据）。
  - `5c19896133c8aa3d34354a56b18e75524aaf9f0f`（分支最终提交）：经 Lead 追加授权修复 `plugins/mcp/src/engine/windows-command.ts`（对照仓内 HomeCLI `historyInvocation` 策略杜绝 Windows 批处理命令注入，完整透传字面 argv）。
- **双亲合并入整合线**：`9edc7f0db19388e0c207ae8baf46c55a360d65d6`（父 1 `83c8832e432aff0ca6c101c7c446ea95808c3f34`，父 2 `5c19896133c8aa3d34354a56b18e75524aaf9f0f`，`workbench.tsx` 与 A07/A08 零冲突自动合并）。
- **独立审查记录**：`t1gs/report01.md` → `report02.md` → 终审 `t1gs/report03.md`（`APPROVE`）。

## 行为与红线核验

1. **脱敏 `stderr`、明文凭据拦截与 Windows 批处理安全启动**：
   - `GroupStdioTransport` 与 `diagnostics.ts` 限量 4096 字节聚合、清除控制序列，区分正常 EOF 与被迫提前结束（非 EOF / 溢出均按最后完整换行截断并标 `truncated: true`，避免半行秘密或半个 UTF-8 字符泄漏），按完整选项名分词识别驼峰/连字符/下划线凭据参数并脱敏原值，且不误杀 `--sort-key=name`、`--primary-key`；坏来源逐行隔离并在存在隔离行时暂停清理孤立凭据。
   - `windows-command.ts` 仅对已解析的 `.cmd`/`.bat` 使用系统 `cmd.exe /d /s /e:on /v:off /c` + 成对引号 + `%%cd:~,%` 防环境变量展开，拒绝 NUL/CR/LF/Ctrl-Z、带引号路径与超 8191 字符输入，缺失批处理在 spawn 前拒绝；原生 `.exe`/`.com` 维持 `shell: false`、隐藏窗口与仅按所属存活正 PID 调用 `taskkill.exe /PID … /T /F`。Windows 实机验证通用 `.cmd` / 通用 `.bat` / `node_modules/.bin` npm 风格 `.cmd` / 原生 `node.exe` 均完整透传原 8 项与新增 16 项参数且零意外标记文件（安全边界：不延伸至批处理脚本内部自行去引号、开启延迟展开或二次 `call` 解释）。
2. **按源网络策略、逐跳校验、配置指纹重授与 OAuth 重登**：
   - HTTP/SSE/OAuth 统一经 `network.ts` 按源分区校验：主动配置的本机回环/私网字面地址源内放行；域名逐地址解析（拒绝混合内外网与 DNS 返回的 IPv4 映射 IPv6）并用已验地址拨号；同源 GET/HEAD 最多 4 跳（第 5 跳拒绝）、每跳重验且禁止重放 POST；全链贯穿实时 Engine MCP 入口自连检查；跨域 OAuth 仅允公网 HTTPS。
   - 本机许可绑定 `(sourceRevision, configFingerprint)` 及宿主/库实例，配置往返改回递增连接代次强制重授；仅改显示名/启停且配置相同时条件推进原许可，在线改名后自动重连使用最新来源；冷发现等待、发送前与交付前统一精确优先撤权中断（含精确资源与模板重叠场景），已送达未知结果严守 K06 不换键重发；OAuth 支持预注册客户端 ID、固定回调端口、取消重登与异机粘贴回环 URL 单次兑换（绝不请求粘贴 URL）。
3. **A22 可移植导出契约、三页签 UI 与 `grantPanels` 解耦**：
   - `@huhu/plugin-mcp/engine` 导出 `exportPortableMcpSources`，严格只产出 `{ format: 1, sources: [{ namespace, transport }] }`，逐项白名单新建对象，绝不泄漏 `cwd`、命令路径、参数秘密、URL、请求头、env、认证/令牌、本机标识、启停、许可或工具开放决定。
   - 三页签（「服务与策略」/「工具目录」/「外部来源」）统一中文导航，分离展示 Web 密钥与工具密钥，工具目录 ≥150 条虚拟化，跨页保留筛选，`useEngineEvents` 联动刷新并丢弃并发过时预览；客户端版本取 `plugins/mcp/package.json`（清除硬编码 `"0.0.1"`）；`GatewayGrantPanelContribution` 扩展点解耦 `SshHostGrants`（工作台以 `kernel` 注册，SSH 停用时仍可查看并撤销主机授权）。

## 验证证据

- **实施者定向单测（`t1gn/report10..13.md`，Windows 11 / Node v24.21.0 / Vitest 3.2.7）**：
  - 最终提交 `5c1989613` 涉及 3 个测试文件：`mcp-sources.test.ts` **52/52**、`stdio.test.ts` **12/12**、`mcp-routing.test.ts` **18/18**（合计 **82/82**，先保留 `report12.md` 75/76 的 Windows 批处理首次失败，修复后全部转绿），定向 Oxlint **0 诊断**。
  - 前序同分支全套受影响 8 文件（`report11.md`）：`tool-directory.test.ts` 5/5、`network.test.ts` 6/6、`mcp-sources-panel.test.ts` 12/12、`settings-pages.test.ts` 9/9、`system-motion.test.tsx` 22/22 全过；`check-css-classes.mjs` 与 `check-css-duplicates.mjs` 均通过。
- **Lead 整合树合并后实测（`wt-integration` @ `9edc7f0db`，`FreeRAM=33.61 GiB`，`C: 42.98 GiB / 81.9%`，`D: 249.29 GiB / 73.2%`，全机互斥锁串行执行）**：
  - `packages/workbench-app/test/settings-pages.test.ts`：**9/9 通过**。
  - `packages/workbench-app/test/system-motion.test.tsx`：**22/22 通过**。
- **待 Lead 后续验收与统筹（未运行，不宣称已过）**：
  - Wave 1 组级门禁串行执行 6 份 MCP 相关 Playwright E2E spec（重点含 `mcp-aggregation.spec.ts` 的 UX14 SSH 停用撤销回读、P3 181 条虚拟目录滚动/键盘、A09 三页签/脱敏复制/配置变更重授回读，以及 `gateway-availability.spec.ts`、`gateway-package-boundaries.spec.ts`、`acceptance.spec.ts`、`u02-shell.spec.ts`、`ux-matrix.spec.ts`）。
  - `README.md:54` 与 `docs/mcp.md:4,116` 旧英文标签更新纳入 A24 文档同步。

## 整合树停用来源复核

`57dc4d911` 先撤销已停用来源，再等许可写入。启用保留精确授权检查。Windows 的 mcp-sources.test.ts 55/55，t1h1/report03 留存首败，t1gy/report05 静态复审通过。真实发布、重授与回收待整合树验证。
### 2026-12-23 Windows 整合复验

Lead 在 `feat/workbench-delivery-integration` 的 `a9b99ddd4336aa48c5e1a9257b77fdc0a808abcb` 上执行。仅本批文档另有变更。主检出 A 临时目录 `w1-repair-build-01` 对应 `pnpm --config.verify-deps-before-run=false build`，退出 0，含桌面打包前构建与样式核对，A/B/C 均 0。随后 `w1-f123-e2e-01` 通过共享验证槽、独立桌面运行 Playwright，单 worker 共 11 过，0 失败，0 跳过。筛选、命令和原始结果见总编排临时目录同名 JSON、本次 out.log 和 monitor.log。仅覆盖下列本票相关场景。
- `tests/e2e/workflows/mcp-aggregation.spec.ts` 4/4。关闭发布和短检回收、停插件与切库无旧连接，P2 聚合和即时撤权，P3 来源页与真实资源，A09 三页签键盘导航、脱敏与配置变更重授。未替代真实外部 OAuth 环境。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

[六态](../../2026-12-22-workbench-delivery-program/source/windows-e13-9bec8ab27.json) 的 OAuth 等待 60 秒内两端都保留相同尝试，未交换、未刷新、未调用，最后确认取消。桌面 54 次状态成功、6 次未收回执，Web 53 次请求成功、10 次状态请求失败。失败均在 mcp.oauth.status。待核对定时重查对上次在途请求的影响。另需恢复隔离凭据服务。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

[Windows 分段验证](../../2026-12-22-workbench-delivery-program/source/windows-unit-af29cfd2e.json)。缓存后慢查询原实现会取消在途状态。f2d8fb21a 复用既有读，仍保留终态、取消和卸载。模拟时钟使后续键盘焦点失败，改为调用实际轮询回调并核对退出清退，17/17。实机以及凭据仍待验。

## 2026-12-26 · Windows 两宿主六十秒与入口 af29cfd2e

[Windows 真实登录等待](../../2026-12-22-workbench-delivery-program/source/windows-e13-af29cfd2e.json) 使用隔离回环发起，桌面与 Web 各一次等待 60 秒，状态查询各 60/60，同一授权尝试保持、交换/刷新/工具调用均 0，取消回读成功。本轮不包含真实系统凭据写入。

## 2026-12-26 · 目录与恢复机制 a0de99d2e

[真实示例库](../../2026-12-22-workbench-delivery-program/source/windows-journeys-ebb231a20.json) 导航、网关和工具目录的两项采集成功，人工核对时发现 1440 像素筛选 tasks.list 后名称逐字竖排，说明挤出操作开关。另有后台页遮罩覆盖前台的问题，自动化两档采集等待空清单失败，实库已有 Git 同步和资料库文本索引两项内置计划。上述样本不用于公开文档。新增几何断言与修复分开复测。

## 2026-12-26 · Windows 整合版 62aff085f

[Windows 真实过滤](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json) 1024 像素下仅留 tasks.list，名称实测 10 行、表格溢出，开关右边界超出滚动区。截图流程另在 1024 与 1440 两档命中两个同名计划。比对 versioning.sync-pull 和 versioning.sync-push，周期分别是 30 秒和 1 分钟。待检两个独立计划标识、文本索引和所有操作。不能通过去掉长描述、缩小开关或仅取第一行解决。

## 2026-12-26 · 凭据存储、计划与 Windows 独立桌面复核

[MCP 来源](../../2026-12-22-workbench-delivery-program/source/windows-unit-c4bf15152.json) 55/55。独立桌面[网关 4/5](../../2026-12-22-workbench-delivery-program/source/windows-journeys-92d56b457.json)，停用 MCP 后的 CLI 概览仍需定位。按[凭据存储决定](../../2026-12-22-workbench-delivery-program/source/vault-credentials-20261226.md)继续核对完整副本与临时设备授权。

## 2026-12-26 · Windows 实机与边界复验

定向通过。f02392ae8 桌面回环 OAuth、窄窗和大字号 2/2，工具目录、停用与恢复 5/5。分享和显式同步已核对，待同版。 见[Windows 回执](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f02392ae8.json)。
