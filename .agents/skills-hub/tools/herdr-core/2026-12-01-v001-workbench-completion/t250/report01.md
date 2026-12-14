# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t250
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t250/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t250/report01.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

- 提交 `f2e3e6d924df95dd441a9f116996bc1b1214e2b6`，仅改 [tests/e2e/visual-audit.spec.ts](../../../../../../tests/e2e/visual-audit.spec.ts)。
- [状态清单](../../../../../../temp/skills-hub/dev/2026-12-01-v001-workbench-completion/capture/states.md) 和 [原型采集脚本](../../../../../../temp/skills-hub/dev/2026-12-01-v001-workbench-completion/capture/proto-capture.mjs) 可在主检出回读。两端通过同一状态 ID 配对。
- [原型截图目录](../../../../../../temp/skills-hub/dev/2026-12-01-v001-workbench-completion/capture/proto/) 内有 176 张 1280×800、DPR 1 的 Claude 浅色 PNG。Chromium `158.0.8127.18`，每个状态使用新的浏览器上下文。截图隐藏原型演示区，宽度预览对照两端 800×600 模块容器。
- 生产 spec 每个状态有一个独立用例，启用条件是 `HUHU_SHOTS_DIR`。每例用独立 Vault 和 Chromium profile，经 CDP 固定几何尺寸。复用 Huhu 的隔离 HC、回环 SSH 跳板及 SFTP、IMAP、Wiki 模型和测试 Vault 方法。受限知识搜索用独立 Electron 窗口打开实际回环邀请，只授予样例项目 A。HC 下载阶段用接口夹具复现。

### 对照范围

| 原型及确认版本 | 状态数 | 对照点 |
| --- | ---: | --- |
| 工作台修复 `4f8bf797` | 53 | 公共骨架、表格和日期，Vault 菜单、属性、系统回收站、任务状态、账本九页、邮件、标签栏、自动化、扩展和网关 |
| #19 homecli `4a87fc9c` | 29 | 两机侧栏、首用和设置、Space、终端分栏、Agents 和历史、Files、Changes、提交确认、worktree、同目录双机 |
| #20 SSH `a7800215` | 37 | 主机表单与存储不可用、跳板和逐跳认证、连接会话、分栏、文件及编辑冲突、传输和隧道、设置 |
| #18 知识库 `a6d49fdd` | 27 | 全部资料、记住和来源侧栏、记忆详情和回溯、纠正和墓碑、审核、检索与受限主体、Wiki、整理、Skills 和 Agent 接入 |
| v001 `782f1908` | 30 | R1/R2 窗控、遮罩与选择框，R3 全局时区和 DST，R4 单任务状态入口，R5/R6 直连和派生 Space，R7 文件操作与相邻五种面板 |

### 已验证

- 五份原型经 `flock temp/dev/verify.lock node <proto-capture.mjs> <proto>` 采集 172 个状态，追加四个状态经相同命令附状态正则采集。全量及追加的 [采集记录](../../../../../../temp/skills-hub/dev/2026-12-01-v001-workbench-completion/capture/proto/results.json) 与 [追加记录](../../../../../../temp/skills-hub/dev/2026-12-01-v001-workbench-completion/capture/proto/results-subset.json) 均无控制台、页面脚本或请求错误。
- 仓库没有独立 E2E tsconfig。以仓库严格基础配置和 Electron preload 声明建立 [定向配置](../../../../../../temp/skills-hub/dev/2026-12-01-v001-workbench-completion/capture/tsconfig.audit.json)，含依赖夹具所需的 DOM 与当前 Node 标准库。执行 `pnpm exec tsc --noEmit -p temp/dev/2026-12-01-v001-workbench-completion/capture/tsconfig.audit.json`，退出码 0。
- `pnpm exec playwright test tests/e2e/visual-audit.spec.ts --list` 列出 176 个用例。逐一复核清单、两个原型 run、PNG 文件名及 Playwright 用例 ID 完全一致，PNG 文件头均为 1280×800。[用例清单](../../../../../../temp/skills-hub/dev/2026-12-01-v001-workbench-completion/capture/playwright-list.log) · [回读结果](../../../../../../temp/skills-hub/dev/2026-12-01-v001-workbench-completion/capture/artifact-verification.log)
- 本交付只有采集工具，定向 Vitest 无相关业务单测。

### Modern Web Guidance

- `accessibility`、`dialog` 和 `platform-controls-dismiss-dialog` 指导使用原生角色、可访问名称和真实键盘动作进入、观察及关闭弹窗（“Every interactive element and some landmarks need an accessible name”）。控件没有可访问名称时，原型采集采用控件自身声明的稳定属性。
- `motion` 指导两端模拟 reduced motion 并停用截图动画，使输出反映稳定的界面状态（“Always respect reduced motion preferences”）。

## 阻碍与接续

生产执行、逐对视觉比较、实机控件和真实服务行为尚待 Lead 取证。部分旧原型的具体控件或新增 v001 入口可能在候选中缺失。驱动失败时写 `<ID>.app.FAILED.png`、`visual-audit-failed` 注记和文本附件。Electron 尚未产生可用渲染窗口的失败只会留下诊断，Playwright 的通过数量不能单独作为截图验收结果。原型和生产使用各自的合成数据，匹配业务和交互状态，比较界面时请核对对应标题和控件。Windows 窗控/DWM、深色和其他主题、真实远端账户以及发布套件本轮未运行。

### Lead 运行

在 Linux 已构建的目标 checkout 根目录运行。现有 SSH 装机验收的隔离 Secret Service 可复用。

```bash
capture=/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture
mkdir -p "$capture/app-before"
HUHU_SHOTS_DIR="$capture/app-before" \
HUHU_HOMECLI_HC_BIN="$(command -v hc)" \
PLAYWRIGHT_JSON_OUTPUT_FILE="$capture/app-before/playwright.json" \
flock /home/wta/projects/huhu/temp/dev/verify.lock xvfb-run -a pnpm exec playwright test \
  tests/e2e/visual-audit.spec.ts --workers=1 --reporter=list,json -g 'ux-|h19-|s20-|k18-'
```

整合后改用 `app-after` 输出目录，移除 `-g` 跑全部状态。重跑单态可用 `-g 'v001-ssh-more-menu$'`。优先复核 `ux-ledger-overview`、`k18-memory-detail`、`s20-files-drawer`、`v001-chrome-task-modal`、`v001-tasks-status`、`v001-homecli-terminal`、`v001-ssh-more-menu`。核查每个状态恰有一张成功或失败图，并对照 JSON 注记和未生成截图的状态。

## Lead 验收

- 清单决定：done（2026-12-01，Lead 核对提交 f2e3e6d9 及 176 张原型基准图、states.md 与 proto-capture.mjs，静态检查与格式化通过；后续由 Lead 在 main 上执行 visual-audit.spec.ts 并交 pi 视觉验收）。
