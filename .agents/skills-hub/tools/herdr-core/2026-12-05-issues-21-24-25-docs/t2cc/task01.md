# task01.md Issue #25 现状源码审计、上游复用核对与需求简报

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2cc`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2cc`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cc/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cc/report01.md`
- 业务票据和验收 — 无（当前为文档准备与调查阶段，不预建 `evidences/` 报告）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 无（首次派发）

## 目标与输入

为新建 Change `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/` 完成全面、可核验的源码现状调查、上游复用台账与需求简报。**本任务仅写文档，严禁修改任何代码、测试、配置或依赖，严禁派发子 Agent，严禁运行构建或测试。**

必读输入：
1. `/home/wta/projects/huhu/AGENTS.md`（重点关注「未发布阶段：不做任何兼容」「强制执行复用优先原则」）
2. `/home/wta/projects/huhu/.agents/skills/dev-intake/SKILL.md` 及 `assets/brief.md`
3. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
4. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/source/issue-25.md`
5. `/home/wta/projects/huhu/.agents/dev/notes/index.md` 及与插件/工作台/MCP/自动化相关的 context 笔记

必须实际读取并核实的源码与上游（当前 `main` HEAD 为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`）：
- `packages/contracts/src/plugin-manifest.ts` 及所有导出/引用 `PluginManifest` 的位置
- 全部 10 个内置插件清单（`plugins/*/package.json`、`plugins/*/src/**/manifest*` 或插件注册入口）——逐个列出 `id`、当前 `activation`、硬/可选依赖、暴露的能力/UI 贡献/定时回调、以及在 `defaultEnabled` 新规则下是否建议设为 `true` 及理由
- `packages/kernel/src/exposure.ts`、`plugin-manager.ts`、`plugins/external.ts`、`capabilities/system.ts`、`dispatcher.ts`、`apps/engine/src/boot.ts`
- `packages/workbench/src/plugins/PluginCenterModule.tsx`、`packages/workbench/src/contributions.ts` 及所有消费 `plugins.list` / 启用状态的 UI 入口
- `plugins/automations/src/engine/periodic-plans.ts` 与相关调用方（核对插件停用后计划 `blocked / plugin-disabled` 的接入现状）
- Issue #25 提到的测试文件及仓库内隐含假设“所有内置插件默认启用”的关键单测/E2E 夹具（核对 `tests/e2e/shell.spec.ts`、`tests/e2e/workflows/web-share.spec.ts`、`apps/cli/test/cli.test.ts`、`apps/engine/test/tool-access.test.ts`、`apps/engine/test/external-plugins.test.ts` 及公共 test helpers）
- 本地 `temp/sources/deepseek-harness`（核对其本地提交与 Issue #25 引用的 `841f76d3c51966375ebed9b25512ebce4ac02079` 差异，读取实际存在的插件管理与可选包实现）
- 重点冲突调查：Issue #25 正文含「旧 Vault 的确定性处理」（外部扩展历史 `enabled: true` 迁移逻辑），请核实当前 Vault 插件偏好文件的真实存储格式与落盘路径，并对照 `AGENTS.md`「未发布阶段：不做任何兼容」记录客观事实与冲突点（交由后续架构阶段在 `decisions.md` 定案）。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、`/home/wta/projects/huhu/temp/sources/deepseek-harness`、`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/`
- 可写业务范围 — 仅允许写入以下三个文件：
  1. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/research.md`
  2. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/reuse.md`
  3. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/brief.md`
- 禁止改动 — 任何源代码、测试、配置文件、其他 Change 目录、`source/` 原始快照、`topic.md`、`manifest.tsv`、`task01.md`
- 预期产物 —
  1. `research.md`：按模块逐项核对的当前事实（相对路径、真实符号、行为与缺口）、全部 10 个内置插件清单全量普查表、测试前置假设盘点、与 #24/#21 的耦合点清单、以及 `AGENTS.md` 无兼容条款与 Issue #25 旧 Vault 处理的冲突事实。
  2. `reuse.md`：复用优先台账（① Huhu 现有实现 → ② `temp/sources/deepseek-harness` 具体文件/提交/符号 → 拟复用与不照搬边界）。
  3. `brief.md`：按 `dev-intake/assets/brief.md` 撰写的需求简报，引用 `source/issue-25.md`、`research.md`、`reuse.md`，标明目标、当前事实、范围与非目标、成功条件和待决问题。

## 验收与验证

1. 三个文件均已落盘且使用简洁准确的中文，所有仓库路径、符号和行号均来自本次实际读取（标注观察基线 `b391f0a6`）。
2. 所有 10 个内置插件清单无一遗漏，清楚区分“现状事实”与“拟议方案”。
3. 文档内全部相对链接指向真实存在的文件（不链接尚未创建的 `spec.md`/`plan.md`，若提及后续阶段请用文字说明而非死链）。
4. `git status` 仅显示允许写入的文件变化，无任何源码改动。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。以目标机器及连接上下文核对自身 `HC_TERMINAL_ID`。manifest 的 `terminal_address`、`task`、`status` 分别记录执行者地址、当前文件名、当前状态。
2. 先查准确的报告路径。已有身份匹配的终稿则仅回告路径；报告身份不符时停止并说明。无终稿时，只有 manifest 当前行匹配且为 `active` 才开始。指针过期或身份不符时交回 Lead，清单由 Lead 维护。
3. 一个终端同时执行一项任务。同一任务的重复消息接续原执行。
4. 在给定范围内写产物并核对链接与 `git status`。不改 topic、manifest、task 或其他目录。
5. 按下方格式完成回执。先写完整临时稿（如同目录 `report01.md.tmp`）并核对身份，再用不覆盖目标的方式（如 `ln` + `rm`）发布终稿 `report01.md`。
6. 终稿发布后执行 `hc send t2c8 "已完成 t2cc/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cc/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cc
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cc/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cc/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出交付文件绝对路径、观察基线 SHA、关键发现摘要（不超过 15 行）。>

## 阻碍与接续

<无阻碍写无；否则给出阻碍与恢复条件。>

## Lead 验收

<worker 留空。>
```
