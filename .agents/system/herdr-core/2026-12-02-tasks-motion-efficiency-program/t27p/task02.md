# Task 02: Stage 1 Pass 5 —— t27p 剩余四项

- **工作树**：`/home/wta/projects/huhu-program-work`（`feat/tasks-motion-efficiency`，Lead 已提交上一轮改动）。同一工作树另有 worker，**不得 commit、stash、reset、checkout，不改可写范围外的文件**。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report02.md`；写完后终端输出 `DONE t27p`。
- **约束同 task01**：不兼容旧实现；前端改动先走 zh-modern-web-guidance；不放宽断言换绿；单测加锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单文件>`；不跑 E2E/构建/lint/knip。
- **本轮实机证据（Lead 在构建后的同一候选上运行）**：`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/<id>.log`，以及 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/r/<id>/**/{error-context.md,trace.zip}`（trace 可用 `unzip -p` 读取其中 `*.trace`/`*.network` JSON 行，或 `pnpm exec playwright show-trace --help` 了解格式；不要启动图形界面）。
- **上一轮 Lead 复验结果**：通过 —— W-A、U04 100%/125%、MO03 删除焦点、MO08 记忆详情、MO08 档案排序、添加邮箱三步、nx10、任务解锁自动派发。

- **可写范围**：同 task01，另加 `packages/ui/src/motion*`、`packages/workbench/src/settings/**`（仅当动效设置确有产品缺陷）。

1. **motion-perf**（`tests/e2e/motion-perf.spec.ts:321`）：`motionEnvironment` 返回 `{ prefersReducedMotion: false, effectiveMotion: "system" }`，用例要求 `"full"`。按 mo 规格核对动效设置的取值语义（system 跟随系统且系统未要求减少时是否应解析为 full），决定修产品的 effective 解析还是让用例先显式设置「完整动效」。修后确认 mo11 剩余流程无其他已知阻塞。
2. **acc-palette**（`acceptance.spec.ts:2078`）：点击任务命中后活动模块是 `notes` 而不是 `tasks`（2099 行）。证据 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/r/acc-palette/`。这是命中身份路由错误，查 CommandPalette 命中的 kind/plugin 与 `workbench.tsx` 打开逻辑（任务文件在 Vault 中也是 Markdown，可能被当作笔记打开）。
3. **tl-graph**（`tasks-layout.spec.ts:205`）：观察器只收到初始 4 个资源，没有 `TaskGraphView-*.js/.css`，但图可见。证据 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/tl-graph.log` 与 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/test-results/`。核实 Electron 渲染器加载方式（自定义协议或 file:// 是否进入 Resource Timing）、关系图 chunk 是否在初始包里被静态引入或 modulepreload。若 B8 懒加载确实失效，修产品；若是观测手段在该协议下不可用，换成可靠观测（例如在主进程用 `session.webRequest`/协议拦截记录请求，或比较 `import()` 前后模块注册）。
4. **safe-copy**（`safe-tags.spec.ts:263`）：在 `app.evaluate` 里 `clipboard.writeText(sentinel)` 后，`expect.poll(hasSentinel)` 始终 false——xvfb 下和宿主显示下都失败（`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/r/safe-copy/`、`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/r/safe-copy-host/`）。查是否有应用代码在复制失败后清空或改写剪贴板（如拒写反馈后的清理、30 秒清理计时器误触发），或主进程 clipboard 在此环境只能读到 selection；以证据决定修产品还是改用例的观测方式。
