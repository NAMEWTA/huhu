# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fg（Windows 本机默认 Core，HC_TERMINAL_ID、hc get、topic.md 和 manifest.tsv 一致，外部 Lead 收取）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fg\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fg\report01.md
- 业务验收报告 — 本派发无独立业务报告。联验沿用主树 .agents/skills-hub/dev/changes/2026-12-13-program-system-alignment/evidences/03-sessions.md 等原票，由 Lead 更新。
- 执行结果 — done（实施交回，待 Lead 串行验证和凭据分类）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-legacy
- 版本 — alignment/legacy，基准 f1f70fe928f76a0603feb6bdfea52b790b6ac051，提交 09250cc4d08d0554167d2020be1daaef861b0d15。以 git -c core.symlinks=false 显式列名提交，提交后工作区干净。未合并、推送、清理或派发。
- 首轮依据 — D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214\freeze-f1f70fe92\11-all-e2e\ 下的 errors-current.json、report.json 和相关 results/<sub>/error-context.md、操作记录。只读。范围内 40 项，其中 18 项启动超时，20 项其余产品或用例处理，2 项交 Lead 分类。不代表复测结果。无附件。
- 依据主树联合规格第 4 节、组合票 03、P7+U 的 J10 和 U09 既有回执。沿用 HistoryPanel 的修订复核、工作台抽屉助手、P7 终端提示符等待、共享控件样式和版本确认流程。已按 Modern Web Guidance 调整禁用说明与焦点断言。

### 文件

- plugins/homecli/src/ui/HomecliModule.tsx
- plugins/homecli/src/ui/history/HistoryDetail.tsx
- plugins/homecli/test/workbench-motion.test.tsx
- tests/e2e/agents/hc09-shared-file-tree.spec.ts
- tests/e2e/agents/hc10-change-graph.spec.ts
- tests/e2e/agents/homecli-control-ownership.spec.ts
- tests/e2e/agents/homecli-machines.spec.ts
- tests/e2e/agents/homecli-terminal-canvas.spec.ts
- tests/e2e/agents/homecli-workbench-tools.spec.ts
- tests/e2e/agents/u01-commit-graph.spec.ts
- tests/e2e/agents/u09-homecli.spec.ts
- tests/e2e/shell.spec.ts
- tests/e2e/workflows/acceptance.spec.ts
- tests/e2e/workflows/ops-ux11.spec.ts

### 首轮对应关系

行号均指冻结基准。保留原业务对照和性能门槛，未新增跳过条件。

- 引擎启动 18 项。agents/hc09-shared-file-tree 30、108、137，hc10-change-graph 42、113、184，homecli-machines 949、1021、1119，homecli-workbench-tools 11、57、100、241、354，u01-commit-graph 14 工作区和同步两条，workflows/acceptance 2120、2183。范围内原先缺少显式就绪等待的 20 处统一用 20_000 ms，包括重开及 U03 切库。保留原有其他明确时限。拖放和粘贴路径按 PowerShell 与 POSIX 分别校验，保留回车前未执行和回车后实际输出。
- agents/homecli-control-ownership 126。先移出行内焦点、确认未固定，再按粗指针常显与精细指针默认隐藏核对。行高亮、按钮悬停、选中、键盘焦点、独立固定和触摸命中仍分别检查。
- agents/homecli-machines 71、396 限定当前终端区域，排除同名近期按钮。424 等子终端退出并从工作台按钮发 Ctrl+K，避免终端接管快捷键。699 两台模拟 Linux 机共用同一 POSIX 路径，本机保留实际路径和文件未删对照。799 按紧凑弹窗 440 和 441 px 边界检查两侧 10 和 14 px。
- agents/homecli-terminal-canvas 198，shell 607、1360，workflows/ops-ux11 17。等待 Windows 提示符，按宿主 shell 执行 PID、前台中断、跨重开变量计算和 ANSI 输出。保留原终端身份、进程连续性、真实输出和主题切换检查。
- agents/u09-homecli 16、208、275。本机历史书签以 Vault、连接代次、机器、Space、修订和目录区分，Core 信息晚到仍触发重新读源，目标机继续按 Core 隔离。补单测覆盖重新读取与分栏切换。整机失败注入前等工作目录初始结果，明确断言范围选中。390 px 用已有抽屉入口，先检查输入草稿，再检查分栏调节及同一终端的独立输出。
- shell 1467、1536 和 workflows/acceptance 698。恢复和分支按钮关联可见禁用原因，补共同原因及不同原因的单测。逐项预览后返回并核对焦点，按 12、24、36、48、52 的实际展示批次检查前 50 条全集、旧记录、外部目录排除及桌面和 Web 预览。详情内取消固定后检查消息仍在，返回检查排序和落盘。
- shell 2460 走确认提交并检查说明、暂存文件、成功反馈和图谱。2605 等接回指定分栏并激活，按对应叶节点核对关闭回执和重开布局。3885 等启动弹窗关闭，定位开发者测试台并核对输入、非法 JSON 提示、禁用及合法调用。workflows/acceptance 64 按已有任务用例只定位未退出的撤销提示，仍核对撤销前后版本和最终完成。

## 阻碍与接续

- shell 1394 的新建主机弹窗明确报本机受保护的凭据存储不可用。shell 1911 保存同步认证后仍提示重新配置，现有快照未证明与前项同因。两项保留原断言，交 Lead 使用隔离凭据夹具分类。hc09 137 首轮停在引擎等待，后续模拟 SFTP 也需同类夹具。未接触真实用户数据、凭据或系统存储。
- 未改其他产品模块、tests/e2e/helpers、.claude、业务报告或协调清单。U09 的 Core 信息晚到、分栏收起和 MCP 表单焦点是根据代码及首轮时序判断，仍需实测。若 shell 3885 在输入值已核对后仍可调用，请 Lead 转 packages/workbench 的 GatewayModule 排查。对启动超时项，首轮未覆盖就绪后的下游断言。

### 未运行项

按 task01.md，Lead 独占额度。未运行单测、Playwright、类型检查、lint、构建、打包、安装、截图或任何其他验证。以下命令均待执行，无通过结论。

### 待 Lead 验证

在整合候选上使用隔离 Core、临时 Vault 和受保护存储测试夹具。按主树资源门槛逐项串行，Playwright 单 worker。每行的 -g 对应用例名或其唯一片段。三个完整 spec 覆盖其全部首轮失败。凭据项独立运行。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
pnpm e2e tests/e2e/agents/hc09-shared-file-tree.spec.ts -g 'A10 Home CLI|A10 笔记'
pnpm e2e tests/e2e/agents/hc10-change-graph.spec.ts
pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts
pnpm e2e tests/e2e/agents/homecli-control-ownership.spec.ts -g '本机与目标机历史行'
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '停用 SSH 后添加|添加机器遇到|同路径双机查看文件|hc01 A1 A7 A12|hc01 A14|hc02 同机独立项目|hc02 文件标题|hc02 本机关联'
pnpm e2e tests/e2e/agents/homecli-terminal-canvas.spec.ts -g 'A6 收起接回原 Shell'
pnpm e2e tests/e2e/agents/homecli-workbench-tools.spec.ts
pnpm e2e tests/e2e/agents/u09-homecli.spec.ts -g 'U09 本机目录|U09 从其他项目|U09 整机范围|U09 Web 390'
pnpm e2e tests/e2e/shell.spec.ts -g 'ACC-AG-08|ACC-AG-04 homecli|homecli 历史：列出 Space|homecli 历史：Codex 和 Pi|版本与同步：文件历史|homecli 递归分栏在两个 Space|能力网关：开放'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'ACC-WB-05|homecli 历史固定|U03 知识库侧栏|命令面板：桌面和 Web|命令面板：清空或关闭'
pnpm e2e tests/e2e/workflows/ops-ux11.spec.ts -g 'UX11 桌面保险箱'
pnpm e2e tests/e2e/agents/hc09-shared-file-tree.spec.ts -g 'A10 SFTP'
pnpm e2e tests/e2e/shell.spec.ts -g '远程连接：使用模块密码|同步设置用 Versioning 凭据'
```

## Lead 验收


Lead 已核实交回范围、提交 09250cc4d08d0554167d2020be1daaef861b0d15 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第三十六轮起的记录及组合 04。
