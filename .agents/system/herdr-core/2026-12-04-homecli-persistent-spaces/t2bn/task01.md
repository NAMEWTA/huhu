# task01.md E2E 结束时回收临时 Vault 的私有 Core

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bn
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bn
- 当前任务 — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report01.md
- 业务票据和验收 — 无（测试基础设施；为阶段三所有 E2E 运行准备）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bn task01`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls（分支 `hc/controls`）
- 接续依据 — 无

## 目标与输入

问题：每轮完整 E2E 会遗留约 16 个以临时 Vault 为作用域的私有 `herdr-core serve`。hc 0.1.22 把每个作用域的 Core 放在 systemd 用户单元下（`hc-serve-*`、`hc-hold-*`，holder 会在 serve 退出后重启它），所以 `tests/e2e/helpers/launch.ts` 的 `stopVaultProcesses` 用 SIGTERM 结束带 `HUHU_VAULT=<vault>` 的进程后会被重新拉起。Lead 已在 2026-12-04 手工停掉 56 个这样的单元。

要求：
1. 读产品如何为 Vault 启动私有 Core（`plugins/homecli/src/engine/` 中 HC 客户端／运行时环境：`HC_SOCKET`、`XDG_CONFIG_HOME`、`XDG_STATE_HOME`、`HC_SESSION` 等），以及 `hc server stop|status` 的行为（`hc server --help`）。
2. 把测试收尾改为受支持的停止方式：例如对该 Vault 的 Core 以同一环境执行 `hc server stop`（必要时等待 holder 与 serve 单元都退出），再结束残余进程；覆盖所有会为临时 Vault 或临时 HOME 启动 Core 的 E2E 夹具与验收辅助（至少 `tests/e2e/helpers/launch.ts`，并检查 `candidate-desktop.ts`、`external-agent-desktop.ts` 及以 `huhu-auto-`、`hc-ea-`、`hc-a.` 为前缀的夹具）。产品本身在 Vault 关闭时保留 Core 属于持久 Space 的设计，不改产品行为。
3. 不得影响用户默认 Core（`/run/user/1000/herdr-core/default.*`）及其他会话。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `tests/e2e/helpers/**`、其他 E2E 夹具中的收尾函数、`scripts/accept-linux-candidate.sh` 若同样遗留则一并修改。
- 禁止改动 — 产品代码（`apps/**`、`plugins/**`、`packages/**`）。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/controls` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

可在本机用临时目录手工复现：以临时 Vault 的环境启动一个作用域 Core（例如 `hc server start` 或产品同款方式），调用新收尾函数后 `systemctl --user list-units "hc-serve-*" "hc-hold-*"` 中对应单元消失、进程不再被拉起；把复现命令与前后输出写入运行附件目录。Lead 随后运行一个 E2E 文件核对单元数量。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task01/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report01.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/controls`。
5. 回执先写临时稿 `report01.md.tmp`，核对后用不覆盖目标的方式发布为 `report01.md`（如 `ln report01.md.tmp report01.md && rm report01.md.tmp`）。
6. 发布后在终端输出 `DONE t2bn task01` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```
