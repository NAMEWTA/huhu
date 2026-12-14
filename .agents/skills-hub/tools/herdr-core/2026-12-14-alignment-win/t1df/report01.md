# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1df（Windows 本机默认 Core，HC_TERMINAL_ID=t1df）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1df\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1df\report01.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences 下的 09-terminal.md、16-web.md 和 17-integration.md，均未改动
- 执行结果 — done（worker 已交回，待 Lead 验收）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui
- 分支 — alignment/ui
- 基准 — eded7bca8303d950646a99d215ba2c0bf277698c
- 提交 SHA — 5680fe0e08e2f9b46f3d3f3856638ed354598daf
- 提交后工作目录干净。仅本地提交，无合并、推送、附件或新取证产物。由终端回告本回执绝对路径。

### 本次提交的文件

- plugins/homecli/src/ui/HomecliModule.tsx
- plugins/homecli/src/ui/SessionBrowser.tsx
- plugins/homecli/src/ui/WorkbenchAgentTree.tsx
- plugins/homecli/src/ui/WorkbenchSpaces.tsx
- plugins/homecli/src/ui/workbench-tools.css
- plugins/homecli/test/workbench-motion.test.tsx
- tests/e2e/workflows/p7-web.spec.ts

### U09 与 U16

对照主树已确认原型与 17-integration 中 p7-2026-12-14T09-29-56-809Z 和 win-p7-web-r2/product 两份 phone-homecli-agents.png。旧图仅作差异依据。原 Windows 场景断言空 Agents，无法覆盖会话状态和定位操作。

- 触屏抽屉依次提供机器管理及新建会话、全部会话、会话历史、需要处理、工作区及机器树、Agents。待处理入口按等待输入与未读完成显示，进入后复用会话筛选及分组。Agents 保留父子折叠与待处理筛选，提供定位或预览、复制地址。
- Web 只列当前已绑定工作区中获授权的会话。无法核对时不展示推测的计数。历史数量在抽屉开启且本机目录可核对时读取，查询限定当前目录。保留只读及离线限制，Web 不能附着的子项标明仅桌面可附着，禁用相应操作。未修改能力、授权、宿主或引擎。
- P7 Web 的共享启动与退出接入现有隔离 Core。仅 homecli 场景经配对浏览器和既有 Web 路由创建两个 Shell 会话，隔离 Core 提供运行中和等待输入状态。用例核对服务端会话 ID、终端地址、状态、导航顺序、触控尺寸、筛选结果、原窗格深链、布局及启动次数。保留隔离 CODEX_HOME 历史列表、详情读回与返回，其余入口流程及桌面 p7-sessions.spec.ts 未改。
- **Modern Web Guidance** 用于触屏目标、可访问导航、窄屏换行与滚动处理。

## 阻碍与接续

实现无阻碍。Web 范围以当前授权工作区为限，远端离线时不推测历史条数。取证方案使用 Chromium 触屏模拟、真实 Web 授权与会话绑定、隔离 Core 状态。没有启动真实 Codex 或 Pi 进程，未在实体手机或多台真实主机验证系统手势、剪贴板及终端交互。真实设备覆盖与 Windows 新截图仍待 Lead 安排。

### 未运行

按 task01.md 的验证额度约定，未运行任何验证，包括单测、E2E、类型检查、lint、视觉截图或真机验收。未安装依赖、构建或打包。新增断言及交互结果均待实测，旧报告中的通过数不计入本提交。

### 待 Lead 验证

请按主树资源门槛在整合候选版本串行执行，一次一项。以下为 PowerShell 建议命令。两项 P7 各用全新输出目录。

~~~powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
pnpm --filter @huhu/plugin-homecli typecheck
pnpm e2e tests/e2e/workflows/h5-navigation.spec.ts -g 'HomeCLI 手机深链' --workers=1 --retries=0

$base = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration'
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path $base ('win-p7-web-homecli-' + [guid]::NewGuid().ToString('N'))
pnpm e2e tests/e2e/workflows/p7-web.spec.ts -g 'P7 触屏入口 homecli' --workers=1 --retries=0
$env:HUHU_P7_DIR = Join-Path $base ('win-p7-sessions-homecli-' + [guid]::NewGuid().ToString('N'))
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts -g 'P7 U09 双机 Agents' --workers=1 --retries=0
~~~

请对照新生成的 phone-homecli-agents.png、phone-homecli-history.png 和 phone-homecli-detail.png，复核入口排列、两条会话状态、原终端定位与历史返回。桌面回归重点为 390px 子任务预览后返回原列表与导航焦点。

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
