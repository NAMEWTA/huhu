# Task 01 · feat/wave-motion R1–R4 修复回执

独立复审列出的 4 项 P2 均已修复并补齐回归单测。提交 `5e8a641a8ee985b38295cbd01f55a015747ddeaf`，基线 `0e9bbd879e4b3899056e51e672dc1a54f9b387ab`。分支 `feat/wave-motion`，工作树干净。

## 修复与回归证据

| 项目 | 修复 | 修复前复现与修复后断言 |
| --- | --- | --- |
| R1 · SSH / HomeCLI 原生模态 | 共享 `Dialog`（含 `FormDialog`）和 `SlideDrawer` 消费现有 `useCrossfadePaneActive()`。失活时在布局提交中立即调用原生 `close()`，保留表单和终端组件。切回时依先父后子的顺序恢复仍被请求打开的模态。 | 修复前，SSH 传输中心和 HomeCLI 新建 Space 在两种动效下切走后仍为 `dialog[open]`。修复后，当旧模块还在正常转场或已经按减少动效隐藏时，两个模块都已退出原生模态。切回可操作原弹窗，SSH 主机草稿、HomeCLI Space 草稿和两端的终端组件节点保留。共享用例另覆盖忙碌抽屉和内层模态的关闭与恢复顺序。 |
| R2 · HomeCLI 历史分类 | 本机保存离场页的数据与 offset，目标分类读取精确查询键的缓存。目标机按 Vault、机器、Space、修订和提供方保留已读取的结果。 | 修复前，本机离场第二页被第一页替换，目标机离场面板出现占位。修复后，两端在松手且查询挂起时都保留离场数据和目标预览。拖动过程查询次数不增加。目标机新回执更新目标分类，Space 修订变化时弃用旧范围的结果。 |
| R3 · SSH 窄屏回焦 | 进入详情时记录原分组和邻项优先级，回焦时按最新目录校验分组与可见按钮。同组候选耗尽时先找最新同组可见行，然后回退搜索。 | 修复前，将最近的网关移出原组并删除已打开的生产主机后，焦点落在网关。修复后焦点落在仍同组的备份主机。另验证新加入的同组主机可接收焦点，原组无可见主机时回到搜索。 |
| R4 · Versioning 迟到成功回执 | 解决和取消的成功分支按发起会话 ID 和已提交的当前会话 ID 校验本地重置。 | 修复前，A 的写入成功并等待查询刷新时切到 B，迟到回执导致 B 已选路径失去当前状态。修复后，解决与取消两条路径都保留 B 的路径、整文件选择和区块选择。 |

R1 平台规则按仓库所用的 Electron 44.9.1 / Chromium 152.0.7977.167 核对。原生模态可以越过祖先的 `inert`，因此用原生关闭释放文档阻塞。组件测试通过 jsdom 观察原生 API 的调用与 DOM 状态，PTY 用组件替身核对 DOM 身份。 [HTML 模态规范](https://html.spec.whatwg.org/multipage/interaction.html#modal-dialogs-and-inert-subtrees) · [Electron 44.9.1](https://releases.electronjs.org/release/v44.9.1)

## 验证

全部验证通过共享 `verify.lock` 串行执行，Vitest 每次运行一个文件。

| 单测文件 | 通过 |
| --- | --- |
| `plugins/ssh/test/host-sidebar.test.tsx` | 6/6 |
| `plugins/ssh/test/workbench-motion.test.tsx` | 9/9 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 8/8 |
| `plugins/versioning/test/workbench-motion.test.tsx` | 9/9 |
| `packages/workbench/test/app-shell-motion.test.tsx` | 12/12 |
| `packages/ui/test/dialog-motion.test.tsx` | 13/13 |
| `packages/ui/test/slide-drawer.test.tsx` | 12/12 |
| `packages/ui/test/crossfade-switch.test.tsx` | 9/9 |
| **合计** | **78/78** |

- `plugins/ssh`、`plugins/homecli`、`plugins/versioning`、`packages/ui` 单包 `typecheck` 各自通过。首次检查时 worktree 缺少 Cordis 与 Cosmokit 的生成声明，TypeScript 回退到 vendor 源码产生诊断。核对主检出的源码与配置相同后，临时链接其已有声明并重跑，验完移除链接。
- 13 个改动文件通过 `oxfmt --check`、`oxlint -c oxlint.json` 和 `git diff --check`。
- 修复前复现实录以及最终测试、类型和静态检查日志见 [验证记录](/home/wta/projects/huhu/temp/dev/motion-r1-r4.6j24kr)。

## 未运行的验证

全仓单测、全仓类型检查与 lint、Playwright E2E、Electron 或浏览器实机、`pnpm build`、`pnpm knip`、打包。验证进程均已结束，验收范围为此提交与上述定向检查。

## Lead 验收

- 2026-12-02 18:30 Lead 核对：`5e8a641a` 已落在 `feat/wave-motion`，R1–R4 全部先红后绿、8 份单测 78/78 通过、4 包 typecheck 与静态检查全绿。`mo01`–`mo10` 全部实现与审查项清零，立即合入 `main`、回收 `t26m` 与 `wave-motion` 工作树。
