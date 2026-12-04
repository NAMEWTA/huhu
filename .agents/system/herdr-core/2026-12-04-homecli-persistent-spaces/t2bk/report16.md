# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task16.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task16.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report16.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md（由 Lead 写，你不改）
- 执行结果 — done

## 成果与运行指针

- `hc/core` 已快进到第五轮整合头 `dca27f43`，并提交 `74e142ea5342f714882e80160540f6bf298d7b88`（`fix(homecli): 移除侧栏机器连接详情卡`）。提交后工作区干净。
- `plugins/homecli/src/ui/WorkbenchSpaces.tsx` 移除机器组内联详情卡。机器行继续显示真实连接状态，展开后直接看到所属 Space 与会话。`plugins/homecli/src/ui/HomecliModule.tsx` 删除该卡专用的登录弹窗及回调。`plugins/homecli/src/ui/workbench-tools.css` 删除卡片和该弹窗的样式。机器管理展开行可读失败原因，可用行尾重试及维护操作。Space 离线提示条显示原因，按连接状态提供「重新连接」或直达该机器的登录入口。[v5 侧栏](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L64-L87) · [v5 离线提示](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L125-L130) · [v5 机器管理](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L282-L310)
- 保留 `tests/e2e/visual-stage3.spec.ts` 的主动断线。夹具先确认 `box`、`lab` 均已连接并看见对应进程，再切断 `lab` 的私有中继以获得「待核对 1」。v5 里持有该会话的 `build-02` 是「未连接」，另有 `staging` 是「连接失败」。真实 HC 将夹具的中继断开报告为 `unreachable`，所以截图中的 `lab` 继续显示「连接失败」。[v5 机器状态](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/model.js#L25-L30) · [HC 状态映射](https://github.com/herdrdev/herdr-core/blob/ce81486e3d4032405060bb823687376fadaa087b/crates/herdr-core/src/remote.rs#L210-L219)
- `plugins/homecli/test/workbench-motion.test.tsx` 覆盖侧栏「连接失败」「需要登录」的状态文字、Space 离线提示里的原因和重试请求，以及从提示条打开机器管理后目标行获得焦点、从「登录」启动维护终端。单测验证原生按钮可聚焦并执行对应动作。实际 Electron 中的 Tab、Enter 操作留给 Lead 复验。

### 已运行

- `volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` 在共享验证锁内运行，38 项全部通过。日志有 Vitest workspace 弃用和 jsdom 不识别 `<search>` 的提示。
- `volta run --node 24.22.1 pnpm --filter ./plugins/homecli exec tsc --noEmit -p .` 在同一共享验证锁内运行，通过。
- 四个改动文件通过 `oxfmt`，三个改动的 TSX 文件通过 `oxlint -c oxlint.json`，`git diff --check` 通过。已按 zh-modern-web-guidance 执行 `search` 与 `retrieve`，相关验证和指南日志在 [task16 运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task16/)。

### 未运行，待 Lead 复验

- `tests/e2e/agents/homecli-machines.spec.ts`
  - `homecli 区分机器协议重连和可见的官方登录终端`
  - `hc01 A14 窄窗的机器行展开完整 SSH 目标与原因，键盘重试一次并刷新当行`
  - `hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态`
  - `hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对`
  - `hc07 A14 机器管理保持当前行，展示失败原因并重试到已连接`
- `tests/e2e/visual-stage3.spec.ts` 重拍 `stage3-sessions`、`stage3-sessions-dark`、`stage3-offline`。核对侧栏机器行和所属 Space 紧凑排列，离线 Space 仍显示重连入口。
- 构建、打包、全仓类型检查、全仓 lint 和 `pnpm knip` 均未运行。

## 阻碍与接续

无。

## Lead 验收

2026-12-04 Lead：合入 `b7dc6f84` 后 homecli 六 spec 47 全过；第六轮评审 sessions／sessions-dark 不再有 P0。done。
