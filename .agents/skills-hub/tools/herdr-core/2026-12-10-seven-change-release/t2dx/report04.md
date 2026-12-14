# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task04.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/task04.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report04.md`
- 业务验收报告 — [#28 07 分票证据](../../../../dev/archive/changes/implemented/refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/07-e2e-and-acceptance-suite-rewrite.md)（由 Lead 写入）
- 执行结果 — done，交回 #28 07 的普通 Linux 终端旅程和零 Go E2E 探针切片。

## 成果与运行指针

- 工作树 `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，分支 `batch/seven-linux-probe`，基线 `15a38aca` 含 `21f51a8061d1f78c22e8af308a7c0241aac0b31a`，交付提交 `fb2f74f080c2c9c0d2d7bc6047fb0eeabf8d8b30`，工作树干净。
- [普通 Linux 用例](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/tests/e2e/agents/linux-environment.spec.ts#L205) 在隔离 HOME、固定 `PATH` 和不可用的 Secret Service 下，先走默认 Shell，再从桌面设置创建和编辑普通 Codex 配置，从常规菜单启动。用例会逐项核对 HC `terminal.get` 的实际 `argv`、相同 PID 的 `/proc/<pid>/cmdline`、三个真实 TTY、无换行提示、键入、粘贴、关回显、中断、窗口改变、退出码，以及保持原 Core 和进程时的引擎重启和屏幕回读。普通文本标记在终端、Engine 输出和直接 HC 输出中核对。
- [Node/POSIX 探针](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/tests/e2e/helpers/interactive-terminal-probe.mjs) 通过真实 `stty`、TTY 事件和进程退出记录观察，使用 Playwright 的实际绝对 Node 路径，不加载宿主版本管理器。受保护测试改用已有受保护路径支持的固定 Pi 安装入口，以取消外置 Go 探针。保留隔离 Secret Service 前置条件、Safe 三态、TTY/resize、合成值分段回显脱敏、同终端返回 Shell、后代回收和批准后换入口拒绝的断言。原生保护宿主仍是这条旧用例的产品依赖；发布和生产源码未改。
- [候选验收脚本](../../../../../../temp/skills-hub/worktree/seven-homecli-environment/scripts/accept-linux-candidate.sh#L4) 去掉第六个 Go 探针参数与 `HUHU_AGENT_LINUX_PROBE`。静态核对用例数与脚本一致，`native=2`、`rule=1`、`package=6`。Modern Web Guidance 用于核对测试里的原生剪贴板事件构造。

## 验证与接续

- 已运行 `bash -n scripts/accept-linux-candidate.sh`、`node --check tests/e2e/helpers/interactive-terminal-probe.mjs`、相关 TypeScript 规格的语法解析和用例声明计数、`git diff --cached --check`，均通过。
- 开发构建与本机 HC 就绪后，普通用例的最小路径为 `pnpm e2e tests/e2e/agents/linux-environment.spec.ts -g 'Linux 普通 Agent 环境可编辑并在保护服务缺席时进入真实 Core'`。
- 受保护用例为同一 spec 的「Linux 受保护 Agent 在 Safe 三态使用真实 PTY、键盘和 resize，并回收后代」。用私有 Secret Service 与原生保护宿主运行。候选 AppImage 可用 `scripts/accept-linux-candidate.sh native APPIMAGE SHA256 GIT_SHA CODEX` 跑两条用例。新提交的 Node 探针、浏览器旅程与候选包均按派工约定只写未跑。Lead 已通过的 `21f51a80` 普通用例证据仅用于原基线。

## Lead 验收
