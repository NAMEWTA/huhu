# 01 Herdr 协议强化与统一拓扑投影

无前置任务。

按[统一调用路径](../design.md#统一调用路径)借鉴 Alma 的请求、订阅、旁观、输入与尺寸封装。复用 `client.ts`、`frames.ts`、`herdr-core.ts` 中的协议处理，连接经官方 `hc connect`。重绘哨兵和已存在的流控分开验证，关闭不重复归还 credit。

扩展已有定向入口 `pnpm exec vitest run packages/herdr-client/test/frames.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-360-mb-大日志倒序扫描与三层状态仲裁) · [design.md](../design.md#形态)（覆盖协议层、重绘哨兵、原始按键、`Aqua` 检测、统一拓扑投影与 15s 离线宽限）
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `electron/herdr/{core-client,core-snapshot}.ts`
交付：升级 `@huhu/herdr-client` 的二进制帧读屏、流控与原始按键直写能力，在 `plugins/homecli` 建立单一事实源 `CoreSnapshot` 投影、`15s` 离线宽限保护与 `spinnerless` 旋转标题节流器。
边界：独占写入 `packages/herdr-client/src/*`、`plugins/homecli/src/engine/snapshot/*` 及对应测试；不修改 `plugins/tasks` 或其他插件。
当前代码指针：
- 已有：`packages/herdr-client/src/client.ts`（`HerdrClient`、`attachTerminal`、`subscribeEvents`）、`packages/herdr-client/src/frames.ts`、`plugins/homecli/src/engine/hc-host-runtime.ts`、`plugins/homecli/src/engine/workspace-layout.ts`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`packages/herdr-client/src/keys.ts`、`packages/herdr-client/src/aqua-health.ts`、`plugins/homecli/src/engine/snapshot/{core-snapshot,spinnerless}.ts`

## 实施要点
- 在现有客户端替换直接连接 Core 的 socket 传输。统一解析宿主 `hc`，约束参数、会话和环境，分离协议标准流与诊断。发现、服务管理、订阅、交互和透传调用都经过同一个适配层。不要把 socket 直连留作失败后的第二条路径。
- 在 `HerdrClient` 中新增 `observeScreen`（带 `\x1b[?9001` 重绘结束哨兵 `PAINT_END`、历史流 `FRAME_CREDIT` 即时回补、避免 >256 KiB 历史截断）。
- 新增 `keys.ts`：识别重绘流末次 `\x1b[?1h`/`\x1b[?1l`（DECCKM 光标模式），仅在用户已接管、同代租约有效时直写用户实际按键，禁止用原始流处理自动投递或审批；支持 Windows 控制台多行转 `Alt+Enter (\x1b\r)`。
- 新增 `aqua-health.ts`：macOS 上校验 `herdr-core` `hello` 登录会话与 `Aqua` GUI 标志，暴露退役 SSH holder 检测信号（非 macOS 平台安全返回无需迁移）。
- 新增 `core-snapshot.ts`：将 `hc` 扁平 `terminals` + 持久布局投影为统一 `Workspace → Tab → Pane` 快照，保留 `lastRead` 与 `15s` 离线宽限；引入 `spinnerless.ts` 剥离旋转标题符，纯动画变更节流至 `1000ms`。

## 验收

- [ ] 以测试会话核对 `hc connect` 的 `hello`、`rpc.discover`、基线订阅、连续帧、异常退出与回收。缺少 hc、错误会话、版本不匹配只报告诊断。确认无 socket 旁路、无重复启动、无孤立连接。
- [ ] 发送超过 512 KiB 的模拟终端历史流时，`observeScreen` 持续回补 `FRAME_CREDIT` 并完整返回尾部内容，零截断；遇到 `\x1b[?9001` 立即收敛而非拖到超时。
- [ ] 刚输入文本后紧跟 Enter/方向键时，经 DECCKM 探测直写原始字节且无 3s 人工延迟；Windows 控制台多行输入正确转换为 `Alt+Enter`。
- [ ] 模拟 Core 单次超时闪断（< 15s）时，`CoreSnapshot` 保持 `lastRead` 快照不清空已打开窗格；超过 15s 后显式标记离线状态。
- [ ] 模拟 `omp`/Claude 标题每 50ms 旋转 Braille 字符时，拓扑刷新被 `spinnerless` 压制在 `1000ms` 节流窗口内，非旋转标题变化仍即时刷新。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run packages/herdr-client/test/client-protocol.test.ts`、`pnpm exec vitest run plugins/homecli/test/core-snapshot.test.ts`。

## 2026-12-29 补充的快照契约

对照[本机协议](../design.md#本机协议核对)，沿用 `subscribeEvents`、`WaitingWatcher`、`workbench-agents.ts` 与 `scopedParent`。不要把原来带标签的会话提醒直接当成全部终端订阅。输出经过库、机器与主体过滤的根状态、阻塞发生、父指针、进程代际和新鲜度。保留 status 为空、已退出、未上报与暂不可达的区别。给 06 提供只读节点身份，不读取协作文件。

- [ ] 首帧到达期间的增量、过滤跳号、missed、同址换代、远端同号、父缺失、伪造标签、循环和重复 blocked 均有样本。断开时立即撤销写权，宽限内只读。重连不重复提醒。
- [ ] 用 `plugins/homecli/test/{workbench-sessions,waiting,waiting-inflight}.test.ts` 逐文件回归，已读完成不影响活跃问题。
