# Task 01 独立 Diff 审查 · v0.0.8 CI 修复合集

基线与 HEAD 均为 `ae4487b8f66fe8e6bdb9b00fe936742b9646987a`。逐行审查 `git diff HEAD` 的 21 份文件（+384 / −104），对照 t1g7、t1g8、t1g9、t1gb 的 report01、工作台改造的 spec、evidence、retrospective 和发布经验 dispatch-checks。审查结论为 **1 项 Blocking**。包内 #5 的主路径已对齐，分类范围仍需收窄。

## Blocking

### B1 · 规格轴 · 临时文件故障被归为目标不支持

- **位置**　`plugins/tasks/src/engine/agent-dispatch-executor.ts:18–21,147,180` 新增对 `controlled_configuration_unavailable`、`controlled_home_unsafe` 的统一分类。`plugins/tasks/src/engine/dispatch.ts:1476–1477` 会将首次未冻结目标的结果落为 `blocked / target_unsupported`，运行抽屉随之提示“不支持受控派遣”。
- **触发条件与证据**　以可运行且参数正常的 Pi 为例，`plugins/homecli/src/engine/pi-dispatch.ts:75,234–240` 读取入口或 helper 计算摘要时，若文件描述符暂时耗尽（EMFILE）或安装更新使文件短暂消失（ENOENT），普通 I/O 异常被转成默认 `controlled_configuration_unavailable`。同样的兜底见同目录 `claude-dispatch.ts:248,261–263`、`agy-dispatch.ts:200–208`、`codex-dispatch.ts:300–307`。另有 Codex `historyProfile:252–268,289–290` 将目录访问异常和明确不安全都变成 `controlled_home_unsafe`。这些故障无需改变参数或协议就可能恢复。该结论来自异常分支追踪，未注入故障。两种原因均可阻塞当前尝试，未据此推断用户永远无法重试。
- **修复建议**　让 Codex 第 276 行将自定义参数单独返回已有的 `controlled_arguments_unsupported`，同步调整 `apps/engine/test/task-dispatch.live.test.ts:168–170` 的原始原因预期，保留包内最终断言。将各驱动已确认的不支持条件与普通 I/O 失败分开，后者回到 unavailable。目录访问失败同理。补一个摘要读取暂时失败的驱动到执行器回归，连同非空参数、确证目录权限不安全三种情况分别断言。仅改集合会混淆同码的不同来源。

## Non-blocking

1. **已有分类边界**　`codex-dispatch.ts:329–332` 的 app-server 帮助命令执行失败与成功但缺协议是两条路径，前者可能超时。执行器第 25–26 行原已将二者都列为 unsupported。AGY 第 249–251 行的 `provider_acceptance_unavailable` 也覆盖探测异常。建议一并区分。Pi 的 0777 入口仍按 `provider_binary_changed` 返回 unavailable，与 Claude 的 unsafe 不同，若要统一应从源头细分。远端 `remote_mcp_unsupported` 仅在传 taskMcp 时产生，执行器第 100–101 行查询未传该字段，不能据此断言本次漏映射。未找到 pi_extension_disabled 或 pi_tool_inactive 的实际生产者。
2. **目录身份与清理**　`plugins/homecli/src/engine/pi-dispatch.ts:193–202,288–315` 先验证物理根，随后又通过原始 root 创建、读取控制目录。静态父链接可用，但验证后父链接被重新指向时，写入位置可能偏离 plan.sessions 对应根。helper 第 147–156 行能拒绝错位启动，不能撤销已写入的 launch.json。建议创建时从冻结的物理根派生控制目录，并在读回时核对。三套驱动的元数据复核无法消除最后一次检查与按路径启动之间的竞争。接受组写符合 t1g7 明确要求，仍依赖安装组可信。
3. **退出取证**　`pi-dispatch-helper.cjs:472`、`agy-dispatch-helper.cjs:381` 的 close 回调直接 rmdirSync，目录已被清理时会抛错。Claude 第 111–118 行有捕获。建议容忍 ENOENT，其他异常保留诊断。三组测试只断言低 077 位为零，建议直接断言低 0777 位为 0600，并在正常退出后核对 socket 和回退目录消失。强杀清理无保证。
4. **CI 时间预算**　`apps/engine/test/engine.test.ts:271–287` 保留默认超时。t1gb 通过时使用了 testTimeout 60000 和 hookTimeout 30000，其中“占位.md”耗时 5055 ms，移回根目录耗时 6803 ms。release.yml:45 使用 pnpm test。建议 Lead 按默认配置复验，若稳定超时仅为对应集成用例设置预算。不能由 Windows 耗时推断 Ubuntu 必挂。

## 已证实通过的关键核对点

以下为静态核对，运行记录仅引用各实施者报告。

- **规范轴**　未见兼容层、跨端宿主绕行或弱化包内断言。git diff --check HEAD 返回 0。用 JSON.parse 读取 knip.json，Home CLI 的 Codex、Claude、Pi、AGY 四个入口均存在，对应 desktop/electron-builder.yml:23–29 和 server/scripts/package.mjs:49–52。
- **POSIX**　Claude、Pi、AGY 的入口和 helper 先解析真实路径，普通文件指纹与助手均拒绝 0002 写位，0664/0775 可过。私有目录仍检查所有者和 0077 位。Claude 使用物理 runs，AGY 使用物理 root，Pi 将已存在的祖先别名解析后创建私有目录并拒绝根本身为链接。稳定的 /var、/tmp 别名未见路径冲突。三套助手以 UTF-8 字节判断本地路径，超过 103 时在 /tmp 下创建短私有目录，监听后先 chmod 0600 再发布签名线程，正常 stop 关闭 server。Windows 保留命名管道。
- **新增夹具**　Claude 的别名用例以真实 cwd 启动，0666 helper 触发 provider_binary_unsafe。Pi 的 .cjs 由 Node 读取，0664 不要求脚本本身可执行，process.argv 能覆盖无 fixtureArgs 的 --help，0777 对应 provider_binary_changed。AGY 的 0775 脚本无桥接证明返回 manual_launch_only，0777 对应 controlled_configuration_unavailable。三者目录 0770 均对应 controlled_home_unsafe。显式 chmod 不受创建时 umask 影响。
- **包内 #5**　`tests/e2e/packaged/packaged.spec.ts:307–362` 的可执行覆盖满足安装预检，缺失已有会话被跳过。Home CLI dispatch.ts:83–105 → sessions.ts:575–576,493–512 → codex-dispatch.ts:274–276 在探测前拒绝非空参数，原因为 controlled_configuration_unavailable。当前执行器第 180 行按未冻结目标返回 unsupported，Tasks dispatch.ts:1477 落库 blocked / target_unsupported。新增 Engine 扫描回归核对 scan-、空的缺失会话列表、session-unavailable、相同 runId、无会话和无提供者记录。
- **第 363–394 行**　OccurrenceHistory.tsx:44,122,152 有触发记录行和“查看触发记录”按钮。OccurrenceDetail.tsx:58,140 提供 operationRef 与标题按钮。AutomationsModule.tsx:91,235 和 RunsPanel.tsx:128–159,195–215 提供导航、行标题、同名 run-detail 对话框、data-run-id、showQueue 与携带 runId 的“打开原任务”。TaskDispatchPanel.tsx:45,428 对应“此 Agent 或会话目标不支持受控派遣。”，第 306 行和 i18n.ts:144 对应 managed-task-run 与任务详情区域。未见选择器或文案冲突。最终两任务 open、空会话及无旧 task-runs 目录与拒绝路径一致。
- **无 CLI 与 E1/A1**　detect.ts:157–165 的绝对覆盖查找失败即返回 null，不回退 PATH。随机沙箱缺失路径在三端均不可运行。标准 Windows node.exe 和 POSIX Node 满足各自执行条件，AGY 只执行 --help，缺少 stream-json 选项即手动限定，且无 verifiedBridge。依赖正常 Node、可读 helper 和私有目录，HUHU_NODE_BIN、HUHU_AGY_DISPATCH_HELPER 仍可被外部覆盖。tasks-module.test.tsx:1396 起覆盖个人模式隐藏、切换 Agent 展示、先选目录、不可用原因与禁用控件，符合 spec.md:71,91 的相关部分。
- **时间、SSH**　describeCron 不附加时区，nextRuns 使用明确时区及 UTC 起点。vault-time.ts:15–25,46–56 指定 locale、时区并按字段组装，Date.now 固定在同年，无默认时区或跨年依赖，前提为 ICU 提供对应时区。窄屏按钮按 aria-label 定位且确认抽屉打开。public-resources.engine.test.ts:215,247–258,475,559 仅桌面分屏跳过两次外部授权，仍分别确认信任、连接数和原会话，其他调用默认保留授权。另一用例仅改超时。
- **Notes、Mail**　notes/src/engine/index.ts:703–704 先校验目标，vault-path.ts:26 在普通文件作为中间段时即抛 INVALID_INPUT / 不是文件夹：占位.md，无需操作系统访问该文件下的子路径。末段文件和缺失目录才进入 service.ts:435–436 的 NOT_FOUND。Mail 恢复使用独立 SSH 口令与回环服务，vault-key.ts:11,157 对应本机口令路径和错误口令拒绝。导出排除明文，解锁前零连接，解锁后核验指纹和实际认证，Safe 仍锁定。新增 SSH 路径无桌面钥匙串依赖。

## 未验证项

本次按只读任务未运行 Vitest、pnpm test、E2E、构建、打包、类型检查、lint 或 Knip，未提交。未实测 Ubuntu 22.04 的 umask 0002、macOS 26 的真实别名和 socket 生命周期、三端 GUI 与钥匙串环境、真实 CLI 十二格矩阵或故障注入。t1g9 的 Windows SSH 整文件结果不覆盖四个 Linux 专属用例。请 Lead 在修复 B1 后按原发布配置复验，重点执行三个 dispatch 测试、Engine 默认超时及 packaged.spec.ts 的“打包后：自动化发生、运行抽屉与任务详情使用同一笔派遣”，核对第 362 行之后的实际跳转、焦点、回执与磁盘状态。


---
## Lead 验收决定
- 清单状态：`done`（2026-12-16）
- 采纳处理：全面采纳 Blocking B1（在 `codex-dispatch.ts` 将自定义参数单独返回 `controlled_arguments_unsupported`，从 `agent-dispatch-executor.ts` 的 `Unsupported` 中移回通用 `controlled_configuration_unavailable` 为 `unavailable`，同步更新执行器与 Engine 回归测试）；同步采纳 Non-blocking #2/#3（`pi-dispatch.ts` 使用物理根派生控制目录、`pi/agy-dispatch-helper.cjs` `rmdirSync` 容忍 `ENOENT`、测试收紧 socket `0o600` 校验）。随后回收 `t1gc` 并由 Lead 串行执行全量静态检查与完整 `pnpm test`。
