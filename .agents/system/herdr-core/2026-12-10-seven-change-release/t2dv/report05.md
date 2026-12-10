# task05 · UX12 任务详情与三项动效轨迹

- 执行者 `t2dv`，检出 `/home/wta/projects/huhu/.agents/dev/worktree/seven-ux-motion`，分支 `batch/seven-ux12-detail`，基线 `597d50a3c3bee1d966491ea4b3f8e23fec42fd89`。
- 实现候选 `d721557775273deaa48cbb1fc1fd444ce172d9bc`。独立轨迹提交 `d49f3c36e6b3b88756dbd52238fdcad33e2466a8`。

## CPU 证据与实现

Lead 的 `temp/dev/2026-12-10-seven-release/detail-cpu` 有 7 开、7 关两个方向的 CPU profile。`/tmp/huhu-seven-cpu-summary.py` 每方向排除首组预热后，打开时 `PageListProvider` 平均含子调用 30.9 ms，`DOMObserver` 选区比较约 36.7 ms。CPU 帧不足以单独认定 Chromium 强制布局归因。

紧凑读写编辑器现按宿主 `pages` 的数组身份复用派生索引。Provider 直接使用已物化清单，Wiki 补全仍可经原来的宿主路由取数。使用同一大小写和重名解析规则，资料库快照变化重新派生，乐观新增在本编辑器保留到宿主确认。共享缓存的发布字段和普通编辑器的宿主取数职责保持原契约。

定向单测通过共享锁逐文件运行，紧凑引用快照 1/1，宿主取数隔离 6/6，宿主反馈及引用路径 27/27，共 34/34。`git diff --check 597d50a3..d49f3c36` 通过。参考 Modern Web Guidance 移除原有同步重复工作，并为实际滚动保留原生输入。

## 真实轨迹与放行

- 原 240 窗口由 Lead 用 `d7215577` 对照复跑。执行日志 `temp/dev/2026-12-10-seven-release/compact-index-budget.log`，指标目录 `temp/dev/2026-12-10-seven-release/compact-index-metrics`。Lead 在整合制品 `dd400be9` 上观察到 240/240 窗口匹配呈现。开详情各次仍有非 GC 长任务，慢帧约 50%，浅色打开 P95 102–110 ms，暗色也有超过 100 ms。索引前移到首帧是待对照验证的解释。候选未达预算。按 Lead 要求，`cb03f57616bf3e56c62d4c15d2f21bf989d1dc29` 在同分支撤回索引实验，保留新增轨迹，供单差复测。
- 撤回对照整合制品 `c61dc4ff` 在 Apple 两主题均记录 59.88 Hz 渲染节拍。打开详情的 rAF 反馈 P95 从索引实验的 89.5–98.3 ms 降到 75.2–80.7 ms，打开仍各 20/20 个非 GC 长任务，慢帧约 49%–50%。对照匹配 233/240 呈现窗口，缺少的 7 个均在浅色，因此浅色呈现 P95 只能作观察。深色 120/120 窗口齐全，打开呈现 P95 为 92.2–96.1 ms。该次对照不支持采用索引实验，原实现也没有满足长任务与慢帧预算。记录在 `temp/dev/2026-12-10-seven-release/compact-control-metrics`。
- 新增 `tests/e2e/workflows/ux-motion-extra.spec.ts`。三条独立 Electron 旅程采样三模块连续打断、账本真实 SortableList 拖拽和图片 CollapsibleHeader 可信滚轮往返。沿用实际 1,000 条夹具、1280×800、Apple 亮暗各一次预热和 20 次，沿用原预算。滚轮记录 User Timing、rAF 和 trace，未匹配到指针 EventTiming 时不引用指针呈现结论。
- Lead 的 `59aa55fe` 制品已跑新增三条轨迹。三模块亮暗各 20 次完成且均匹配呈现，P95 为 72.1/67.7 ms，慢帧为 11.15%/10.80%，非 GC 长任务 4/9，预算未通过。账本拖拽亮暗各 20 次通过，慢帧和非 GC 长任务均为 0，呈现匹配 39/40。图片浅色两方向各 20 次完成，rAF 反馈 P95 34.5/34.1 ms，慢帧和非 GC 长任务均为 0。暗色恢复了图片详情，夹具在已隐藏的树行超时。独立夹具修复 `be6d1da947ef704fa67e9de71126861b363740dc` 已交 Lead，暗色待复跑。证据见 `temp/dev/2026-12-10-seven-release/ux12-extra-desktop.log` 与 `ux12-extra-desktop-metrics`。
- 实施者未运行 Electron、120Hz、构建或全仓检查。Lead 接收两个提交及待复跑入口。新轨迹可独立合入，性能候选是否采用以复跑决定。

---

## 原路径的 UX05 历史回执

### Wave 5 A · UX05 / UI07 设置与插件中心回执

- 执行者 t2dv，检出 `/home/wta/projects/huhu/.agents/dev/worktree/seven-ux-motion`，分支 `batch/seven-wave5-a`。
- 依据 `task04.md` 的 UX05 接续约定及 Lead 对共享用例的补充授权。
- UX05 产品、组件用例与专用旅程 `3d9b30a0f3ff154a0cf27f34645ec5c2fe3cc251`。
- 现分支头及独立消费迁移 `f4fbbc549a3c92e90ca894e9fceedc9379e6b445`。

## 交付

- 设置的密度使用共享分段控件，字号和导航宽度拖动时预览，松手或键盘停顿后提交，失败恢复已保存值。外观与编辑器恢复默认后支持五秒撤销。Web 的 macOS 快捷键标记通过浏览器平台信息回退。
- 网页访问关闭时收起网络字段，开启后把域名放在高级项。应用后显示反馈，访问密钥和本机及外部 MCP 地址沿用共享复制入口。资料库元数据保存有忙碌反馈，数据包使用一次原生保存选择即导出。存储四分区接交叉渐变。
- 插件停用支持五秒撤销，恢复时核对当前包版本并恢复原有默认或显式选择。详情交叉渐变，复核与卸载保留退场内容。健康中心的恢复失败可重试，导出诊断附忙碌和成功反馈，通知共享列表、时区、删除退场及撤销。
- 能力网关收起开发者测试台，MCP 端口保存提供取消和忙碌状态。MCP 服务和 SSH 管理授权弹窗以受控开关保住退场内容，批量策略菜单采用共享锚定浮层。
- `shell.spec.ts` 的消费迁移保留原生保存、相对路径拒绝、SHA-256、实际导入和重复导入错误。设置草稿用实际仍可编辑的导入路径。授权的密度与诊断等待文案定位一并迁移。
- 导航宽度的定向验证覆盖实际预览 token。壳层已有手动拖宽记录时，显示宽度取其记忆值，整合验收应明确这个手动布局场景。

## 已运行

均通过共享锁依次单文件运行。外观 8/8，系统动效 14/14，插件中心 7/7，合计 29/29。覆盖拖动只写一次、失败与取消恢复、网页配置隐藏字段、恢复失败重试，以及 MCP 表单在退场期间继续可见、退场后新草稿和回焦。系统动效夹具仍显示已有 React `act()` 和 jsdom `search` 提示。两个提交均通过 `git diff --check`。

## Lead 验证与合入点

- `tests/e2e/workflows/ux-system-settings.spec.ts` 的两条 Electron 旅程和一条公开 Web 旅程，分别覆盖外观和真实数据包、网页配置及插件与网关、macOS Web 快捷键。网关与健康旧旅程可并入同一候选复验。
- 消费迁移涉及 `shell.spec.ts`、`knowledge/theme-ok-tokens.spec.ts` 与 `workflows/{acceptance,http-lan-capabilities,plugin-center-layout,t3-ui-01-controls,t3-ui-02-appearance}.spec.ts`。完整 shell 套件及 Versioning 段留 Lead/C 的既定队列。
- 按 Lead 指定，`tests/e2e/workflows/web-host.spec.ts:684` 的插件开关定位单列合入。可访问名从「在此 Vault 启用」更新为「在此资料库启用」，保留各宿主的服务结果、权限、菜单及数据副作用断言。
- 实施者未运行 E2E、制品构建、类型检查或全仓检查。UI07 的自动化贡献与两端整合验收继续跟随 B 和 Lead。
