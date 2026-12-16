# 14 SSH 合一控制栏与可调文件区

**已确认，待实施。** 同一连接切 Shell、并排与全宽文件，终端高度恢复，文件与传输状态不丢。

- 对照[规格 S](../spec.md#s)及[决定 D08](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[01](01-surface.md) 交付的标题、尺寸及可访问披露。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S13 远程连接](../prototype/index.html#S13)。
- 见[设计 `02、04`](../design.md)与[terminal.js](../prototype/js/terminal.js)、[terminal.css](../prototype/css/terminal.css)、[review.js](../prototype/js/review.js) 的 sshPage。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/ssh/src/ui/ConnectionWorkspace.tsx:120,465、workbench.css:480、SshModule.tsx、TerminalActions.tsx、FilesPanel.tsx。 [审计](../audit.md)记录了当前差距和调用方。

合并模式条与连接头，次级信息收至操作区，使用通用尺寸和时间。只改 SSH 视图及响应式布局，保持 ssh2 宿主、信任与传输生命周期，不能借 Home CLI 的机器状态。

按审计表的分类负责 `ConnectionWorkspace.tsx:120`、`SshModule.tsx:864`、`SshModule.tsx:888`、`TerminalActions.tsx:64`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/ssh.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 并排文件默认 350，拖动、键盘、窄屏进出、单独 SFTP、子目录返回保持同一连接，终端尺寸更新且输入和传输保留。
- [ ] 独立测试主机验证指纹变化、仅 SFTP、失败重连、传输中断开与取消。拒绝未授权连接；列表时间按库显示。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/ssh/test/workspace-device-layout.test.ts
pnpm exec vitest run plugins/ssh/test/workbench-motion.test.tsx
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/ssh-workspaces.spec.ts -g '一个连接切换三种视图保持目录与输入'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
