# REQUEST_CHANGES

A09 第 1 轮独立差异审查 · t1gs · 2026-12-23

明文凭据仍能进入来源数据、许可预览和诊断复制。另有发现期间撤权未中断等待、OAuth 请求缺少引擎自连检查、Windows 启动能力回退等问题。建议修正后复审。

## 审查依据与证据边界

- Windows，PowerShell，Node v24.21.0。主检出 `main` 领先远端 1 个提交，开始时已有未跟踪的本次交付目录。被审工树 `temp/skills-hub/worktree/wt-slot-1`，分支 `feat/a09-mcp-stderr-policy-reauth`，工作区干净。
- 固定比较 `045345f799c83da3c02671b7eaccbef58eac4e27..e14f68ad07223437eb5193d09838806d1084cc1b`。合并基点为前者，HEAD 为后者，仅 1 个提交，树 `00a6169151fd60af7be7b6b162d563acd5240336`。以下均为仓库相对路径、目标提交行号，单列基线和依赖的除外。
- 已读 `t1gs/task01.md`、A09 票据、`spec.md:18`、`plan.md:35,48,131`、插件蓝图 B10 与第 10 节、`prototype-review.md:20,49,57` 所列 `32a9bf4d…` 原型的 `views-ops.js:273–337` 和 `app.js:1934–1948`。核对了三页签、诊断、重授、委派与重登路径。原型只用于交互对照。
- 执行 `git -C <工树> status --short --branch`、`merge-base`、`diff <范围>`、`diff --stat`、`diff --check`、`git show <目标>:<路径>` 与调用方检索。差异检查退出码 0。额外在内存中提取目标文件的两条正则对合成字符串做匹配，未执行插件或发起网络请求。未改代码、测试或项目文档，未派发、提交或合并。

## 规格

### Blocker

**B1　明文参数漏检，许可框和诊断复制可以出现原值。** `plugins/mcp/src/engine/diagnostics.ts:6–10,29–38,44–52`、`plugins/mcp/src/engine/transport.ts:31–35`、`plugins/mcp/src/engine/import.ts:84–86,307–315`、`plugins/mcp/src/engine/store.ts:14`、`plugins/mcp/src/ui/McpSourcesPanel.tsx:157–172,504–510`。

- 直接配置、JSON 导入及存储解析都依赖同一条 `credentialFlag`。实测它对合成参数 `--accessToken=demoA09`、`--clientSecret=demoA09` 均返回 false，对 `--token=demoA09` 返回 true。前两项的敏感词前是字母，不能满足正则边界。保存后来源对象和手动导出保留完整参数，许可预览用 `JSON.stringify(config.args)` 直接显示。
- 上述驼峰参数整行回显时可被另一条 `credentials` 正则识别，但当子进程仅回显参数值时，等号右边的值未进入秘密集合。第 34 行跳过了未命中且以连字符开头的参数。假设空环境、没有其他匹配参数，单独一行 `demoA09` 通过两条正则，也短于长串阈值。第 52 行保留原文，`plugins/mcp/src/engine/stdio.ts:122–127` → `plugins/mcp/src/engine/runtime.ts:218–238,494–500` → `plugins/mcp/src/engine/index.ts:205–213,257–264` 传到检查和详情，复制直接取同一字段。这段传播链为代码推导。
- 建议统一解析完整选项名和独立值，覆盖常见驼峰、连字符及下划线写法。分别验证创建、修改、导入、磁盘回读拒绝，以及单独回显时检查、详情、复制均无原值。现有 `plugins/mcp/test/stdio.test.ts:18–22,77–89` 直接构造传输，未经过三个入口。

### Major

**M1　撤下开放项时，正在等待目录发现的调用不会立即结束。** `plugins/mcp/src/engine/runtime.ts:435–438,449–491,561–566,717–732`、`plugins/mcp/src/engine/routing.ts:138–168`、`plugins/mcp/src/engine/index.ts:358–369`。

冷连接调用先等 `ensureCatalogs`，完成后才进入 `routing.call` 登记撤权检查。此时若上游发现挂起，另一端撤下该工具，`publicationChanged()` 通知不到这次等待。按名称调用传了 `matchesSource`，也没有 750 ms 列表预算。会话、服务与任务仍有效时只能等发现结束或超时。之后重新解析会拒绝发送，但不满足立即中断。若等待期间又恢复开放，第一次撤权也没有为旧请求留下取消状态。建议从首次等待开始按请求跟踪被撤下的条目，结束时注销，不影响共用发现的其他请求。补真实 runtime 的挂起发现、撤权、恢复开放用例，断言原请求在释放发现前已拒绝、发送次数为零。`plugins/mcp/test/mcp-routing.test.ts:262–282` 只覆盖已发送阶段。

**M2　OAuth 未接入当前 Engine MCP 入口保护。** `apps/engine/src/boot.ts:372–378`、`plugins/mcp/src/engine/network.ts:32–45,97–109`、`plugins/mcp/src/engine/transport.ts:71–73,86–93`、`plugins/mcp/src/engine/oauth-network.ts:5–16`、`plugins/mcp/src/engine/oauth.ts:58,102–111,135–143`、`plugins/mcp/src/engine/credentials.ts:201–211`。

HTTP/SSE 每跳传入实时入口。OAuth 初检和请求都省略了可选参数，发现、注册、兑换与刷新走不到第 40–45 行。即使目标与当前引擎的回环地址、端口、路径一致，OAuth 层也仅作分区和协议判断。这里确认缺失检查，未声称引擎会接受请求或成功兑换。建议贯穿同一入口提供函数，验证初始目标和后续跳转在发出请求前被拒，保留其他端口上的本机来源。`plugins/mcp/test/network.test.ts:38` 仅为 SSE 显式传入入口。

**M3　普通参数会让整份来源配置不可读。** `plugins/mcp/src/engine/diagnostics.ts:6–9`、`plugins/mcp/src/engine/store.ts:10–18,46–53`、`plugins/mcp/src/engine/import.ts:84–86`、`plugins/mcp/src/engine/transport.ts:31–35`。

合成参数 `--sort-key=name` 和 `--primary-key` 均命中，因为连字符被视为新词边界且裸 `key` 被视为凭据。合法排序字段或主键列会被拒。存量文件的任一行触发时整个数组解析失败，连无关来源也不能列出。与 B1 一并按完整参数语义判定，加入普通字段、合法命令名以及多来源回读的反例。

**M4　来源变化发生在预览期间时仍会弹出旧许可。** `plugins/mcp/src/ui/McpSourcesPanel.tsx:90–101,119–135,157–173,588–603`。

点击授权后，预览或随后的查询刷新尚未返回，此时另一窗口修改、删除该来源或改变授权。事件因 `operating.current` 为真且确认框未打开而跳过关闭。之后仅比较点击时捕获的旧 view 和旧 preview，二者一致便打开旧框。删除事件还会清空 selected。后端修订和指纹检查仍可挡住旧配置提交。建议记录预览期间的来源变化并在打开前核对最新来源、指纹和许可状态，失败时丢弃预览。现有 `plugins/mcp/test/mcp-sources-panel.test.ts:311–324` 先等框出现才发事件。

**M5　非正常收尾时仍可能发布半行或半个字符。** `plugins/mcp/src/engine/stdio.ts:59–73,75–86,103–108,122–128`、`plugins/mcp/src/engine/diagnostics.ts:19–28,37–52`。

4096 字节溢出才丢弃残行。若首个 stderr 块只含某个配置环境值的前半段，接着 stdout 解析失败触发 close，finish 立即解码，后续块不再接收。未满上限时前半段不匹配完整秘密值，短片段可原样进入诊断。若恰好停在 UTF-8 字符中间，也可能产生替代字符。建议区分已正常读到 EOF 和被迫提前结束，后者仅发布完整且已脱敏的行并标记截断。补分块之间发生错误和排空超时的验证。`plugins/mcp/test/stdio.test.ts:77–89,100–107` 覆盖的是超过字节上限的情况。

### Minor

**m1　在线改名后的首次自动重连仍使用旧修订。** `plugins/mcp/src/engine/index.ts:288–299`、`plugins/mcp/src/engine/store.ts:117–133`、`plugins/mcp/src/engine/runtime.ts:120–129,257–277,293–323,330–335`。

只改显示名会推进许可并复用连接。之后进程退出，旧连接的 onclose 捕获改名前的 source。重试的 assertCurrent 用最新来源检查可通过，随后 live 以旧对象新建连接，approved 因修订不同失败，catch 清掉重试。后续新请求仍可用最新对象恢复。建议自动重试核验指纹后使用最新来源。`plugins/mcp/test/mcp-sources.test.ts:678–691` 验证在线改名不重启，未再模拟掉线。

## 规范

### Blocker

没有独立于规格 B1 的新增阻断项。B1 同时违反蓝图 B10 与计划第 131 行的明文零泄漏要求。

### Major

**N1　Windows 统一传输时丢失了脚本启动器支持。** 基线 `plugins/mcp/src/engine/transport.ts:80–83`，目标 `plugins/mcp/src/engine/transport.ts:54–68`、`plugins/mcp/src/engine/stdio.ts:1,49–57`。原 Windows 路径的已安装依赖 `@modelcontextprotocol/sdk/dist/esm/client/stdio.js:1,65–73` 使用 cross-spawn，`cross-spawn@7.0.6/lib/parse.js:27–60` 对非可执行文件处理解释器、命令与参数转义。新路径直接使用 Node spawn，未保留这层处理。Windows 上由 `.cmd` 或 `.bat` 提供的来源命令失去原启动路径，受影响的包括依赖 npm 命令包装脚本的配置。违反项目“直接替换旧实现，保留现有能力”。建议在统一传输内复用安全的 Windows 启动解析，避免对所有输入打开 shell。用含空格路径与独立参数验证脚本启动、诊断和整树退出。此项为依赖和调用链对照，未实机启动脚本。

**N2　验收证据未覆盖关键失败路径。** `plugins/mcp/test/network.test.ts:15–58`、`plugins/mcp/test/mcp-routing.test.ts:236–282`、`plugins/mcp/test/mcp-sources.test.ts:1211–1293`、`tests/e2e/workflows/mcp-aggregation.spec.ts:144–150,318–337,1000–1053`。

- 网络用例覆盖两跳、混合 DNS 拒绝和目标判断。未验证第 4/5 跳边界、HEAD、同一域名逐跳改变解析、实际拨号地址与已验地址一致。私网放行只调用 assertTarget。映射 IPv6 作为 OAuth 目标有拒绝断言，未覆盖 DNS 应答中的同类地址。
- 路由测试直接构造后端，确认在途拒绝及不重复发送。第 258 行只要求新调用抛出任意已定义值，无法区分拒权和无关异常。未见以真实 `mcp.executionApproval.revoke` 在发现和调用期间撤权的回归。建议精确核对错误原因、发送次数、监听释放与审计结果。
- OAuth 重新开始与旧回调被拒有覆盖，但没有传 `callbackPort`，也没有分离检查不同主体、同一固定端口重复绑定及粘贴地址零访问。工具目录 160 行的证据来自模拟尺寸的组件测试。新增 A09 E2E 先筛到单项，仅验证改后需重授，未完成重新确认和回读。SSH 停用用例只断言提示，撤销保存用例在 SSH 可用时执行。建议补停用状态下撤销、保存、回读，以及真实大目录滚动和键盘跨虚拟窗口用例。

### Minor

**n1　手册入口仍是英文旧标签，需交集成时更新。** `README.md:54`、`docs/mcp.md:4,116` 仍引导用户找 Tools 等。实际入口见 `plugins/mcp/src/ui/McpSection.tsx:10–23`。两份文件均超出 A09 写入范围，由 Lead 统筹文档和截图核对。

## 已证实通过的核对项与限制

1. **范围及默认权限**　34 个文件，新增 1698 行、删除 647 行。范围限于插件、6 份工作流 spec、工作台扩展点与两份相关测试。`packages/workbench-app/src/workbench.tsx:21,271–275` 只增加 SSH 组件导入、kernel 面板注册及传入 registry，未触及 A07/A08 逻辑。`plugins/mcp/src/engine/index.ts:53–67,118–126,266–269` 沿用 `packages/contracts/src/mcp-routing.ts:191–220` 的默认关闭与高风险单独开放，新来源默认停用。未见旧传输分支、双写或旧许可补授权。无修订许可在 `store.ts:24–33` 丢弃。客户端版本取 `plugins/mcp/package.json:3`，见 `runtime.ts:23,131`，插件源码未见硬编码旧版本。
2. **诊断及回收**　`plugins/mcp/src/engine/diagnostics.ts:14–28,44–60` 聚合 4096 字节，溢出丢弃末尾残行并按 UTF-8 输出字节再限长，清零原缓冲，去终端转义和 Cc 控制字符。正常完整行能处理跨块 Authorization、Bearer、Basic、Token、API Key 与配置环境值。强制提前结束见 M5。
   - `stdio.ts:21–31,122–158` 从当前 child 取 PID，排除缺失、非正、自身和已知退出，重复 close 共用 Promise，Windows 仅按 PID 调用系统 taskkill。POSIX 保留负进程组 TERM、探活、超时 KILL 与管道释放。`plugins/mcp/test/stdio.test.ts:32–106` 和 `plugins/mcp/test/mcp-sources.test.ts:305–340` 有模拟及真实子树、旁路进程断言。
   - **尚不能证明 PID 绝不复用。** 检查退出状态与外部程序按数字 PID 执行之间有时间差，未绑定进程身份。根已退出时跳过，工具失败只退回 child.kill。当前证据不证明曾误杀或遗留。建议 Lead 在受控环境验证根提前退出、清理失败及身份变化时拒绝清理，避免将正常路径结果外推。
3. **网络**　`plugins/mcp/src/engine/network.ts:16–45,50–73,97–111` 和 `transport.ts:71–93` 允许同源显式回环、私网 HTTP/SSE，域名解析逐地址比对分区，自定义 lookup 仅返回已检查的结果。阻断链路本地等受限段。重定向只接受同源 GET/HEAD，最多跟随四次，每跳重验，POST 不重放。跨源 OAuth 只接受公网分区 HTTPS，实际引擎请求另查 DNS。浏览器打开授权页的解析由浏览器完成。OAuth 自连例外见 M2。
4. **许可、委派和 OAuth**　`plugins/mcp/src/engine/store.ts:62–65,91–168`、`index.ts:157–176,215–225,282–299,333–345`、`import.ts:267–278` 绑定来源、修订、含连接代次的配置指纹、主机、库实例和操作集。写入前及提交前复核，配置往返改动不会复活旧许可。直接改名或启停仅推进相同配置的原许可，未匹配时不补授。
   - `routing.ts:40–51,81–103,138–184` 与 `runtime.ts:478–491,616–658` 在发送前和交付前复核，路由阶段中断等待，在 finally 清理计时器、监听及订阅。只有 taskActive 时按 50 ms 轮询，有信号时监听中断。未见换键重发。已发送后撤权优先返回拒权，不能推定上游未执行。普通会话发送后中止的`routing.ts:166` 未附 `runtime.ts:656`通常提供的关联号，建议补核查。发现阶段限制见 M1。
   - `oauth.ts:46–96,103–145,164–237`、`index.ts:118–126,401–405` 支持预注册或动态注册、可选端口、取消清理及重登。粘贴分支校验尝试归属、绝对地址、回环 origin 和路径、唯一 state、期限和唯一 code，兑换前删除 redeem，使用该次 PKCE verifier。未见主动请求所粘贴 URL。
5. **A22**　`plugins/mcp/package.json:6–9`、`plugins/mcp/src/engine/index.ts:25`、`plugins/mcp/src/engine/import.ts:335–345` 对契约内来源逐项新建对象，按输入顺序仅产出 `{ format: 1, sources: [{ namespace, transport }] }`。严格相等断言见 `plugins/mcp/test/mcp-sources.test.ts:1211–1240`。没有复制其他配置、路径、文本、认证、标识、启停或开放决定。手动导出第 303–332 行用途独立，不能交给 A22。
6. **UI 与扩展点**　`plugins/mcp/src/ui/McpSection.tsx:10–34,131–166,214–222,302–323`、`McpSourcesPanel.tsx:82–101,401–410,459–464,568–576` 落地中文页签、密钥分列、详情归焦、跨页保留筛选与来源事件刷新。面板只收到工具密钥 ID 和名称。`ToolPolicyCatalog.tsx:412–419` 与 `packages/ui/src/components/DataTable.tsx:127` 确认从 150 行启用虚拟化。组件键盘及事件断言见 `plugins/mcp/test/mcp-sources-panel.test.ts:209–324`。
   - `packages/workbench/src/contributions.ts:148–156,171–185,204–225` 按插件过滤、按对象身份清理，旧注销不删同名替换。`packages/workbench-app/test/settings-pages.test.ts:66–81` 验证生命周期。SSH 面板由 kernel 持有，`packages/workbench/src/gateway/SshHostGrants.tsx:34–46,57–67,92–104` 在主机查询不可用时仍列出已存授权，具备管理权限且库可写时可取消并提交。
7. **六个 E2E 差异**　以下均位于 `tests/e2e/workflows/`。未见删除整条业务验收或新增跳过。覆盖缺口见 N2。

| 文件与目标行 | 核对结果 |
| --- | --- |
| `acceptance.spec.ts:1357–1359` | 进入工具目录后继续原策略冲突流程。 |
| `gateway-availability.spec.ts:6–24,67–118,164–168` | 默认页断言改为服务页选中，后续进入目录操作，中文标签逐一核对原面板 ID。 |
| `gateway-package-boundaries.spec.ts:20–22` | 只补目录切换，保留陈旧策略场景。 |
| `mcp-aggregation.spec.ts:84–155,318–337,664–707,732–747,816–872,914–916,955–998,1000–1053` | 主机排除断言移至目录可见之后，保留资源、提示、窄窗和 OAuth 流程。新增取消重登和剪贴板写入精确断言。 |
| `u02-shell.spec.ts:204–206` | 重载后主动切到目录，保留可见断言。 |
| `ux-matrix.spec.ts:560–579` | 进入目录后继续筛选、开关、批量预览和焦点恢复。 |

## 验证状态与裁决汇总

- 规格轴 7 项，Blocker 1、Major 5、Minor 1。规范轴另计 3 项，Major 2、Minor 1。优先解决 B1，修复后按同一数据链检查 UI、诊断、复制与回读。
- 本轮只读。静态差异检查通过，未运行 Vitest、Playwright、类型检查、构建、打包或桌面实测。测试通过、失败、跳过均无本轮执行数据，没有仍在执行的验证。`t1gn/report10.md` 所述 100 项单测通过仅为实施者记录。真实桌面、异机浏览器、系统密钥环、进程回收及完整视觉对照仍待 Lead 验收。

## Lead 验收

- 2026-12-23：认可全部审查意见（B1、M1–M5、m1、N1、N2；n1 英文手册标签归 A24 统筹）。已通过 `t1gn/task11.md` 派发 `t1gn` 在 `wt-slot-1` 一次性返修后提交 `t1gs` 复审。
