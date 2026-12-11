# HomeCLI 首次启动与收起现场

实施提交 `f0a5d735a6bb70e60568cba800fe78cc2641475a`，分支 `batch/seven-launch-reliability`，父提交 `ccb57c2cbac41c29e41dbaa386468dbf2969d40a`。修改 5 个文件。提交后工作树干净，等待 Lead 整合验收。

## 首次启动

冻结候选的 perf 和 shell 两份 trace 都停在标题栏首次点击之后。点击分别耗时约 303 ms 和 307 ms，随后等待 `launch-shell` 超时。perf 终态仍显示 Vault 空 Space。两份 trace 只有 Playwright API 记录，无法从中还原失败瞬间的 DOM 事件目标。

Lead 对同一原包做了三次独立点击。三次均在可用的「新建会话」按钮上收到 pointerdown、pointerup 和 click，随后显示启动对话框，终端洪流 p95 分别为 32.7、33.4、35.2 ms。第二轮按钮在页面时钟 1354 ms 启用、1574 ms 禁用、1599 ms 再启用。第三轮对话框打开后，入口再次短暂禁用。现场证实首屏可用性会变化，历史失败的那一击是否落在这个窗口仍待验证。

`HomecliModule.tsx` 原先在已有所选 Space 的可写布局时仍会因后台读取布局禁用标题栏，点击处理也会丢弃启动意图。现在标题栏和空工作区启动表单使用当前 Space 最近确认的布局，保留写入占用、布局错误、绑定及检出检查，提交仍携带 Space 修订、布局版本与原请求 ID。定向单测覆盖后台读取时打开表单，以及关闭时入口离线、恢复后遵从用户焦点的两种路径。按 program.md 的 C04，perf 和 shell 现在都在实际显示的对话框中明确选择 Shell。保留 10 MiB、100 ms、跨标签重排、会话标识及真实终端回读断言。

## 收起全部视图

冻结栈精确落在 `visual-stage3.spec.ts:450`，即关联检出已成功展开、确认收起全部视图、已显示「视图已收起」和「打开原终端」，随后在 Vault 根目录第二次展开时等不到 `src/ui/`。同候选相邻 stage3-files、stage3-files-dark 均通过。Lead 原包复测两次，一次同位置失败，一次通过。夹具在两处检出都创建了 Pane.tsx。原件没有记录当时的树模型焦点或面板重挂载，无法据此认定实时刷新丢失展开状态。

原来的 ArrowRight 依赖树模型当前焦点，调用后直接等待下一层。共享场景函数现在把树定位在显示目标检出路径的「文档与目录」区域内，点击目标目录行，逐层确认 aria-expanded，再确认 Pane.tsx 和 workspace.ts。点击复用现有 FileTree 按行路径聚焦并切换目录的处理。收起全部视图和文件预览断言保留。

前端修改参考 Modern Web Guidance 的对话框触发、焦点恢复和键盘可访问性指南。

## 已核对

- 已读取冻结目录的两份启动 trace、三份 error-context、e2e.log，以及独立诊断目录的 terminal-entry/test-report.json 和 parked-tree/run.log。上述运行结果均属于父提交。
- 实施者执行 `git diff --check` 和 `git show --check --oneline HEAD`，均通过。

## 未运行的验证

实施期间验证时段归 Lead，未收到本检出定向单测时段，且本检出无 node_modules。实施者未运行单测、E2E、构建、类型检查或截图。修订后的候选尚待实测。请在有依赖的整合候选依次执行以下命令。E2E 使用该候选的桌面构建、可执行的 HC 和现有桌面验证环境。

```sh
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
HUHU_HOMECLI_HC_BIN="$(command -v hc)" pnpm e2e tests/e2e/perf.spec.ts -g '终端吞吐' --workers=1
HUHU_HOMECLI_HC_BIN="$(command -v hc)" pnpm e2e tests/e2e/shell.spec.ts -g '跨标签移动分栏与重排标签保留实际终端' --workers=1
HUHU_HOMECLI_HC_BIN="$(command -v hc)" HUHU_SHOTS_DIR="$(mktemp -d)" pnpm e2e tests/e2e/visual-stage3.spec.ts -g 'stage3-(parked|files|files-dark|close-all|terminate)$' --workers=1
```
