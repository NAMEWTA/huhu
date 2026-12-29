# 03 三级生命周期资源治理与恢复

直接依赖为 [C1.02](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md)。界面对应[走查记录](../prototype-review.md)中的 C1，确认后再实现可见变化。

复用 sessions.ts 和 session-store.ts。Windows 分支测数量阈值，Unix 行为用状态机夹具；恢复参数去重，活动子进程不能被回收。

扩展已有定向入口 `pnpm exec vitest run plugins/homecli/test/workspace-lifecycle.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-4三级资源治理active--sleep--2mb-rest--pty-room-archive) · [design.md](../design.md#核心不变量与接口深度评价)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `electron/herdr/{sleep,restart,archive}.ts`、`server-go/internal/herdr/{corerest,ptyroom,corelost}.go`（PM-356/368/369/387/395/510/511）
交付：落地可逆三级资源治理（闲置休眠 → 2MB 原地驻留脚本 → PTY 配额独立 `"room"` 归档）、`keptFlags` 参数白名单、`60s carry()` 唤醒过渡与异常批退自愈。
边界：独占写入 `plugins/homecli/src/engine/lifecycle/*` 与对应单测；持久化状态落在 `<stateDir>/homecli/{sleeping-panes,archived-tabs}.json`（原子写 + 文件戳并发保护）。
当前代码指针：
- 已有：`plugins/homecli/src/engine/sessions.ts`、`plugins/homecli/src/engine/launch.ts`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`plugins/homecli/src/engine/lifecycle/{sleep-manager,kept-flags,rest-shell,pty-room-guard,crash-recovery}.ts`

## 实施要点
- 废除一切按“文件未写入”误关活跃标签的逻辑；仅对支持恢复且经进程树核验无后台任务（白名单忽略 `git fsmonitor--daemon` 等守护进程）的闲置窗格执行休眠。
- `kept-flags.ts`：为 Claude / Codex / Pi / AGY 维护精确的 `value / variadic / bool / dropBool / dropValue / dropSub` 旗标清洗表，剔除旧 `--resume`、`--session-id`、`--worktree` 与初始 prompt，杜绝 `resume resume` 崩窗格。
- `sleep-manager.ts`：唤醒时提供 `60s carry()` 过渡层保持旧标题与会话历史直到新进程报出可信会话；任何扫描失败项统一退避让出队列名额（防 PM-510）。
- `rest-shell.ts`（macOS/Linux）：休眠满 30m 原地 `exec /bin/sh` 极轻驻留脚本并通过 OSC 7577 更新恢复命令，不改 PID/Pane ID；唤醒先发回车退脚本再恢复原代理。
- `pty-room-guard.ts`：监控系统剩余 PTY（低于 `max(max/5, 96)`，Windows 按休眠数 >40），按最久未用归档为独立 `reason: "room"` 且**同一原子事务从 `sleeping` 移除**（防 PM-511 死循环）。
- `crash-recovery.ts`：结合持久化布局识别异常批量退出（区别于 60s 内人为击键退出）自动恢复布局；macOS 唤醒旧终端检测到退役 SSH holder 时原地安全重建迁入 `Aqua`。

## 验收

- [ ] 唤醒、回收、重新连接和服务恢复统一通过 [herdr-core 适配层和官方 hc](../design.md#统一调用路径)。关闭视图不等于休眠或回收，不能把无窗格当成终止指令。
- [ ] 完整状态机单测验证 `Active → Sleeping → Resting (OSC 7577) → Archived(reason="room") → Reopen/Wake` 全程可逆，历史与标题在 `60s carry()` 内零闪空。
- [ ] `keptFlags` 对 Claude/Codex/Pi/AGY 四种含旧 `--resume`/`--worktree`/初始 prompt 的命令行清洗后，重启参数无重复子命令或嵌套 worktree。
- [ ] PM-510 回归：4 个连续报错“无会话”的窗格进入指数退避，不阻塞第 5 个可休眠窗格在下一轮进入休眠；含 `git fsmonitor--daemon` 子进程的闲置会话可正常休眠。
- [ ] PM-511 回归：触发 `"room"` 归档后，该窗格从 `sleeping-panes.json` 同步消失且保留在 `archived-tabs.json`，自动恢复扫描器绝不重开 `"room"` 条目。
- [ ] `oxlint` 检查通过，无违规私建业务周期定时器。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/homecli/test/lifecycle-sleep.test.ts`、`plugins/homecli/test/kept-flags.test.ts`、`plugins/homecli/test/pty-room-guard.test.ts`。

## 与协作的交界

自动休眠、驻留和归档只覆盖已证明可回收的受管空闲会话。活跃子树、阻塞、尚未核清的派发、输入与报告、未知代际、外部用户终端都跳过。按已有会话占用信息和保守的保留标记判断，不能要求 03 解析 TSV 或等待 07。07 注册和解除主题占用，只有 Lead 核实不再使用后才可解除。用同一空闲时长比较普通可恢复会话与带在途标记的父会话，重启后标记未核清时仍不得回收。
