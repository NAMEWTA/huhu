# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task10.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task10.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report10.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\09-mcp-redacted-stderr-policy-and-reauth.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a09-mcp-stderr-policy-reauth`，父提交 `045345f799c83da3c02671b7eaccbef58eac4e27`。
- 本次提交 — `e14f68ad07223437eb5193d09838806d1084cc1b`，树 `00a6169151fd60af7be7b6b162d563acd5240336`。起始与提交后工作区干净，已核对暂存清单、`git diff --cached --check`、提交父级及 `git diff --check HEAD^ HEAD`。未推送、合并或更改其他工作树。
- 范围 — 34 个文件限于 `plugins/mcp/**`、对应 MCP 流程的 6 个 spec、工作台 `contributions.ts`、应用注册 `workbench.tsx` 与相关 `settings-pages.test.ts`、`system-motion.test.tsx`。`packages/workbench/src/index.ts` 已整包转出 contributions，无需再加入口。未改 ledger、内核、contracts、锁文件或 Change 验收原件。
- 对照 A09、spec、plan、蓝图 B10/M03/N03 和原型 `32a9bf4d`。按 zh-modern-web-guidance 在实施前完成 search、retrieve，核对页签漫游焦点、虚拟列表、确认框、复制反馈、表单、隐私和安全。复用现有 Segmented、DataTable、KeyValueGrid、ConfirmDialog、CopyFeedbackButton、引擎事件与 ContributionRegistry。

## 交付行为与边界

1. `GroupStdioTransport` 限量收取 stderr 前 4096 字节，整段解码并清除控制序列，截断时丢弃末尾残行。集中遮盖授权头、Bearer、Basic、Token、API Key、口令、参数和环境值，输出再按 UTF-8 字节限长，清空原始缓冲。来源视图与连接检查只返回含 code、signal、error、stderr、truncated 的结构化退出信息，复制只写脱敏片段。直接配置、导入和存储读取拒绝可识别的明文命令行凭据。请使用环境变量引用或认证绑定。
2. Windows 启动隐藏窗口，只对仍存活且属于当前传输的正 PID 调用系统 `taskkill.exe /PID … /T /F`，不按镜像名操作。真实挂起测试确认两个目标根进程与两个 helper 退出，独立 Node 进程仍存活，测试自行回收。已退出根进程不再按旧 PID 追杀。对根进程先退出、已脱离的孤儿进程没有做清理保证。Windows 实测为 node.exe 直接启动，未覆盖依赖 shell 的 .cmd/.bat。POSIX 进程组信号用模拟验证。
3. HTTP、SSE 含上游指定的发送地址与 OAuth 共用目标校验。主动配置的回环与私网字面地址可在配置源内访问。域名解析逐地址检查并用校验结果连接，拒绝混合地址、链路本地与跨区目标。跨域 OAuth 端点仅允许公网上的 HTTPS。仅同源 GET/HEAD 可重定向，最多四跳，每跳重验，不重放提交。防止指向当前 Engine MCP 入口。实测使用回环和模拟 DNS，未访问公网身份服务。
4. 本机许可绑定来源修订、配置指纹、宿主与库实例，确认时及写入提交前复核。配置变更递增连接代次，往返改回也必须重授。只改显示名称或启停且配置完全相同时，按旧许可的确切修订与指纹条件更新，保留先授权检查再启用及在线改名能力。没有匹配记录时不自动授权。撤权与会话中断取消等待，委派还在发现、发送与交付前复核，只有 taskActive 回调的等待每 50 ms 复核一次。已送达上游的副作用不能借取消回滚，不自动重发。
5. OAuth 支持动态注册或预注册公共客户端 ID、可选固定回调端口。取消后可重登。异机浏览器可粘贴回环回调 URL，经同一归属、地址、状态、时效和 PKCE 流程一次兑换，不请求粘贴的地址。复用 `mcp.oauth.begin` 的受控输入分支，未新增默认开放项。SDK 客户端版本取插件 package.json。
6. 默认「服务与策略」分列 Web 密钥、工具密钥计数及任务委派说明。「工具目录」的工具、资源、资源模板、提示词使用中文，150 条起虚拟化。跨页保留目录筛选。「外部来源」支持聚焦详情、显示当前和已授权指纹、变更后重授提示与诊断。useEngineEvents 联动刷新并关闭过时许可确认。GatewayGrantPanelContribution 随注册、替换、注销、启停和移除更新。SSH 授权面板由工作台以 kernel 所有者注册，保留停用 SSH 时查看和清理已有授权的路径。插件不再直接导入 SshHostGrants，扩展点只传工具密钥的 ID 与名称，写权限继续按管理能力与只读状态判定。

## A22 接入

从 `@huhu/plugin-mcp/engine` 导入 `exportPortableMcpSources(sources: readonly McpSource[])`，稳定输出 `{ format: 1, sources: [{ namespace, transport }] }`。输入顺序不变，白名单逐项新建对象。命令、参数、cwd、URL、请求头、自由文本、环境、认证、令牌、主机与本地标识、启停、许可和工具开放决定均不进入同步，目标宿主需自行绑定地址或程序。手动 `mcp.sources.export` 用于本机导出和再导入，含本机声明，A22 只使用上述白名单函数。未在本票接入 Versioning。

## 验证证据

- Windows 11 Pro 10.0.26300，Node v24.21.0，pnpm 12.10.1，Vitest 3.2.7。执行对象为上述提交对应的工作区差异。最终单测后仅将 E2E 剪贴板断言改为轮询等待异步回执，已重做该文件格式化和全部改动 TS/TSX 的定向 Oxlint。
- `TEMP`、`TMP` 均为 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES=D:\Document\code\huhu\temp`。`$slot=D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program`，PATH 前置其 bin。每次验证前和运行中复查物理内存和 C、D，最终轮可用内存至少 33 GiB，C 约 43 GiB 可用、使用 81.9%，D 约 249 GiB 可用、使用 73.2%。NTFS 无 inode 用量。未派发其他 Agent。
- 互斥锁内串行逐文件执行 `node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run <单个文件>`。下表为最终各文件全部用例，不重复累计复跑。

| 文件 | 通过 | 主要覆盖 |
| --- | ---: | --- |
| `plugins/mcp/test/stdio.test.ts` | 7 | 字节边界、拆分凭据与模拟密钥、退出码、信号和错误，Windows PID 及 POSIX 组信号 |
| `plugins/mcp/test/mcp-routing.test.ts` | 18 | 在途撤权、委派失效、新调用拒绝、路由替换与未知结果 |
| `plugins/mcp/test/mcp-sources.test.ts` | 30 | Windows 实际进程树与旁路进程、回环 HTTP/SSE、凭据、重授与回滚、OAuth、同步字段白名单 |
| `plugins/mcp/test/tool-directory.test.ts` | 5 | 搜索筛选和混合目录策略 |
| `plugins/mcp/test/network.test.ts` | 2 | 逐跳重定向、禁止重放、回环自连、混合 DNS 与地址分区 |
| `plugins/mcp/test/mcp-sources-panel.test.ts` | 7 | 三页签、密钥分列与扩展点、160 条虚拟目录、键盘、跨页筛选、复制及事件关闭旧确认框 |
| `packages/workbench-app/test/settings-pages.test.ts` | 9 | 扩展点生命周期和旧注册清理 |
| `packages/workbench-app/test/system-motion.test.tsx` | 22 | 目录归焦、筛选取消、SSH 面板及来源表单退场 |

- 汇总 — 100 通过，0 失败、0 跳过、0 仍运行。首次新增页签测试直接比较 textContent 时因分段组件的前导空白失败，改为去掉首尾空白再精确匹配名称，保留键盘和焦点断言。日志另有 Vitest workspace、锁脚本 Node DEP0190、jsdom 对 search 元素和 React act 的警告，未屏蔽。
- 静态检查 — 同一互斥入口 `node "$slot\with-verify-slot.mjs" -- node <脚本及参数>`，执行 `node_modules/oxfmt/bin/oxfmt --write <改动 TS/TSX>`、`node_modules/oxlint/bin/oxlint -c oxlint.json --format json <改动 TS/TSX>`。首次 Oxlint 报控制字符正则与在途复核计时器用途，改用 Node stripVTControlCharacters，按仓库要求注明技术计时用途并在 finally 释放。最终 33 文件、105 规则、0 诊断。`scripts/check-css-classes.mjs` 通过，1742 类、历史例外 55。`scripts/check-css-duplicates.mjs` 通过，登记与当前均 27。
- 未运行 — 按分工未跑 E2E、全套测试、类型检查、全仓 lint、构建、打包、knip、视觉截图。真实桌面、异机浏览器与系统密钥环仍待 Lead 验收。本机没有为该任务启动开发服务器。工作树按分工留给 Lead 复审与回收。
- 文档核对 — README 与 docs/workbench.md 保留 MCP 管理入口。`docs/mcp.md` 第 4、116 行仍使用原英文标签，相关截图需随整合版复核。文档在本票可写范围外，已列交接。

## 交 Lead 串行执行的 E2E

按 spec 单独执行，Playwright 1 worker。桌面用隔离桌面或 CI，遵守资源门槛。`P4 桌面` 需要可用凭据宿主和 `HUHU_MCP_KEYRING_ACCEPTANCE=1`。A09 新用例通过拦截本次写入验证脱敏复制内容，不写用户剪贴板。

- `tests/e2e/workflows/mcp-aggregation.spec.ts`
  - UX14 工具授权区分可用操作，撤销后同一 MCP 会话拒绝缓存工具名
  - U08 统一目录多选来源与状态，开关失败回滚，混合批量与 CLI 和 MCP 结果一致
  - U08 网关工具写入与独立 SSH 授权保留知识资源组
  - P1 Gateway 添加本地 stdio、检查并开放 echo，重开 Vault 后公开名稳定
  - 关闭发布后短检结束即回收，停插件和切库无旧连接
  - L11 同一 MCP 目录保留外部工具，账本按授权开放、撤权与停用
  - P2 导入三个本地来源、聚合同名工具、刷新分页目录并即时撤权
  - P3 正式来源页面添加服务、预览发布并访问真实资源和提示
  - P7 来源详情显示上游所需的未支持客户端能力
  - 桌面与获邀 Web 窄窗和大字号下显示来源、删除影响和诊断，键盘可取消并恢复焦点
  - P4 独立 Web 工作台通过正式来源页面预览、导入并读取脱敏配置
  - P4 桌面来源页面完成回环 OAuth 登录并注销
  - A09 三页签键盘导航、脱敏诊断复制与配置变更重授
- `tests/e2e/workflows/gateway-availability.spec.ts`
  - 新库默认启用管理插件并可检查内置能力，按键往返所属插件
  - 停用 MCP 后状态栏进入插件中心，网关只提供 CLI、服务端和桌面宿主
  - 端口错误与取消启动保持宿主原状，来源读取失败可重试并保留目录与导入校验
  - 切换后的知识工具按开放名单登记，网关与插件授权均无向量工具
  - 授权到期按库时间解释且不延长
- `tests/e2e/workflows/gateway-package-boundaries.spec.ts` — G8.2 同包批量授权拒绝陈旧策略，Web 缺资源和缺入口返回明确错误
- `tests/e2e/workflows/acceptance.spec.ts` — MCP 管理：逐项即时保存，批量预览遇版本冲突可刷新后保存。服务页回归可同查 UX13 MCP 管理：保存本机端点、复制 HTTP 客户端配置、管理所属插件。
- `tests/e2e/workflows/u02-shell.spec.ts` — U02 工作台侧栏原位展开，文档与知识工具共用一行，通知和调用记录对齐
- `tests/e2e/workflows/ux-matrix.spec.ts` — `U09 X1 G1 W1 S1 扩展、网关与模块标签栏` 下各宽高、DPR、模式与文本缩放参数化用例，按该组标题筛选。

## Lead 验收
