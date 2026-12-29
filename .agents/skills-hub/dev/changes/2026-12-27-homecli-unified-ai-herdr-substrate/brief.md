# 需求简报：HomeCLI 统一 Herdr 底座与跨插件 AI 执行接口重构（C1）

## 当前优先评审直接调用

先审 [P5 终端工作台](prototype/index.html) 和[复刻依据](core-workbench.md)。直接复制、移植 herdr-app 和 Orca 的工作区、标签、分栏、焦点与键盘交互逻辑。字体、字号、像素尺寸、间距和主题按 HUHU 现有组件统一。点击会话行在工作区直开原 CLI。标签或窗格的 × 一次关闭视图，不弹确认，保留进程。结束进程是独立操作。对话、审批卡片与 Team 等 Skill 派遣继续暂缓。

学习 Alma 的统一封装。工作台与插件所有实际执行都经过 [HomeCLI 的 herdr-core 适配层和官方 hc](design.md#统一调用路径)。重排、缩放和回焦只更新视图，首次打开已有终端才按原地址连接。P5 只演示行为，不启动实际进程。

## 2026-12-29 较早的提案

用户希望从项目目录找到所有 Agent，看清谁阻塞、如何接管，让同一模式的成员能用 CLI 自查进度。本轮把轻量工作台作为 C1 面向用户的入口，保留之前约定的全仓 AI 服务、受控任务、多机、工作树、历史与资源治理。只改 Change。下列选择为评审建议，未视作用户已确认。

- 以 [Workspace 与会话走查稿](walkthrough.md)覆盖八项 MVP。工作区沿用 Space 身份，树和关系图共用会话选择。不同任务复用同一进程时，按派发编号查看历史。
- 以 [共享协议](collaboration.md)衔接用户指定的 `D:/Document/code/skills-hub/skills/tools/tools-herdr-core`。每个主题只有一位 Lead 写清单。单人、Team、Swarm、Plan–Executor、Supervisor 及自定义模式均不要求后端编排器。
- 依据[本机协议与复用记录](design.md#本机协议核对)纠正初稿里的假设。禁止把回合结束、进程退出、执行回执和人工结案混成一种完成。旧 P1 仅覆盖[原走查范围](prototype-review.md)。

## 用户目标

将 `plugins/homecli` 与 `packages/herdr-client` 从当前的“工作区终端面板 + 零散受控任务驱动”全面重构为 **Huhu 的统一 Herdr 虚拟化与 AI CLI 执行底座**：
1. 深度吸收 Alma 对 `herdr-core` (`hc`) 的六层封装与工程治理实践，补齐高并发窗格下的通信协议、倒序日志扫描、状态三层仲裁、可靠输入投递、三级资源治理、多机网格与增量状态同步。
2. 抽象出面向 Huhu 全仓插件的**唯一内部 AI 执行服务接口（`homecli.ai`）**与**统一多机代理执行接口（`homecli.herdr`）**——无论是长期记忆（提取/去重/睡眠综合/Wiki 蒸馏）、笔记/知识场景、任务多机派发还是自动化定时提示词，所有需要调用 AI 的插件统一把提示词与上下文经由 HomeCLI 传输执行，彻底消灭分散在各插件里的自建 LLM HTTP 客户端与直连逻辑，保持每个插件模块边界绝对清晰。

## 来源与已有决定

| 来源 | 版本 / 时间 | 相关事实或用户决定 |
| --- | --- | --- |
| 用户 2026-12-27 需求 | 2026-12-27 | 要求认真学习 Alma 对 `herdr-core` 的统一抽象接口，重新设计 HomeCLI 架构；所有插件（长期记忆、知识库、任务等）使用 AI 均通过 HomeCLI 传递提示词与内容，严守模块边界；不考虑历史兼容。 |
| 学习档案 `alma-herdr` | `D:\Document\code\.agents\skills-hub\learning\learning-tutor\alma-herdr\000001-2026-12-26-背景.md` | 深度剖析 Alma 六层 Herdr 架构、`core-client.ts`、`core-snapshot.ts`、`submit.ts`、`sleep.ts`、`hold-park.ts`、`snapshotDelta.ts`、`linesback.go`、`corerest.go`、`ptyroom.go` 及 14 个生产故障复盘（PM-325 至 PM-511）。 |
| Alma 参考源码 | `D:\Document\code\alma` (`main` @ `df7b74cbd`) | `electron/herdr/core-client.ts`、`core-snapshot.ts`、`core-status.ts`、`submit.ts`、`sleep.ts`、`restart.ts`、`hold-park.ts`、`snapshotDelta.ts`、`core-machine.ts`、`worktree.ts`、`server-go/internal/herdrtranscript/linesback.go`、`server-go/internal/herdr/{corerest,ptyroom,corelost}.go`。 |
| Huhu 工程规范 | `AGENTS.md` + `dev-huhu-mode` | 零兼容直接替换；只用宿主官方 `hc` 不随包分发；`homecli` 与 `ssh` 严禁耦合；**接入保持纯净，不为 Claude Code / Codex / herdr-core 安装或要求 Hook**。 |

正式行为规格：[spec.md](spec.md) · 架构设计：[design.md](design.md) · 实施计划：[plan.md](plan.md)

## 初次调研（观察于 `integrate/workbench-completion-20261226` @ `8a90cb28b`，2026-12-27）

- `packages/herdr-client/src/client.ts` 已实现基于 `node:net` 的 JSON-RPC 2.0 + `hello { framed: true }` 9 字节二进制帧复用与 Credit 流控，但缺少重绘哨兵 `\x1b[?9001`、DECCKM 光标模式探测、原始键直写绕开 3s 防抖及 macOS `Aqua` 会话健康校验。
- `plugins/homecli/src/engine/index.ts` 已维护 `HerdrCore`、`HcMachines`、`SpaceStore`（`format: 3`）、`SessionsService`、4 个受控驱动（`CodexDispatch` / `ClaudeDispatch` / `PiDispatch` / `AgyDispatch`）、`WaitingWatcher`（OSC 7501）与 `NativeHistory`；但：
  - 仅通过 `homecli.promptSessions` 给 `automations` 暴露极窄的定时提示词发射口（硬编码限定 `consumer.pluginId === "automations"`）；
  - 没有任何面向插件的结构化/非结构化 AI 提示词执行接口（`plugins/notes/src/engine/knowledge/model.ts` 被迫自建 `KnowledgeModel` + `packages/kernel/src/model-transport.ts` 直连 OpenAI 兼容 HTTP）；
  - 缺少尾向分块倒序扫描（`LinesBack`）、屏幕实时状态三层仲裁、投递后 `ensureSubmitted` 验框补敲、闲置休眠 → 2MB 驻留脚本 → PTY 配额守卫三级资源治理、`ParkedHolds` 列宽泊车及 `spinnerless` 旋转标题节流。
- `plugins/homecli/huhu-plugin.json` 注册了 113 项能力，大量工作台内部布局/交互 RPC 与运行服务逻辑交织在一起。

## 范围与非目标

- **在范围内**，含[场景 6 至 8](spec.md#场景-6-工作区与关系看板)以及下列底座能力
  1. 强化 `packages/herdr-client` 协议与诊断层（重绘哨兵、Credit 流控修正、DECCKM 原始按键、`Aqua` 会话探测与自愈、官方 `hc` 发现与 `hc connect` 协议通道）。
  2. 构建统一 `CoreSnapshot` 投影、尾部 2MB 分块倒序 Transcript 解析器、三层状态仲裁器与可靠输入投递协议（`submit` + `ensureSubmitted`）。
  3. 落地三级资源治理（`Active → Sleep → 2MB Rest Script (OSC 7577) → PTY Room Archive` + `60s carry()` + `keptFlags` 清洗表）、`ParkedHolds` 列宽泊车与 `spinnerless` 增量同步。
  4. 设计并实现跨插件内部服务契约 **`HomecliAiService`（`homecli.ai`）** 与 **`HomecliExecutionService`（`homecli.herdr`）**，提供结构化 JSON / 纯文本一次性提示词执行、会话式交互运行、四维多机目标查询、幂等对账与超时/取消控制。
  5. 强化多机 `hc` Mesh（含远端 `machine.exec` 状态与分片 Transcript 镜像）及单仓/多仓联动 Worktree。
- **不在范围内**：
  - 不在宿主全局配置（`~/.claude/settings.json`、`~/.codex/hooks.json`）注册任何 `PreToolUse` Hook（遵守 `dev-huhu-mode` 纯净接入约束）。
  - 不捆绑 `herdr-core`。保留宿主官方运行时的准备、检测和更新入口，读取协作进度不触发安装或重启。
  - 不与 `plugins/ssh` 共享配置或通道。
  - 不在本 Change 内直接删除旧 `plugins/notes` 的 `KnowledgeModel`（该删除随 C3 一次性清除，确保 C1 自身可独立编译与验证）。

## 成功条件

- 任意业务插件（以 C3 `plugins/memory`、C4 `plugins/tasks`、`plugins/automations` 为验证消费者）只需注入 `homecli.ai` 或 `homecli.herdr`，即可用统一契约向本机或远端已配置的 AI CLI（Claude Code / Codex / Pi / AGY）发送提示词与上下文并收回可校验结果，无需接触 `herdr-core`、PTY 或独立 LLM HTTP Client。
- 工作区启用模式后，成员可核对同号任务与回执，用户可从阻塞提醒直达原现场。断线、退回与重复消息不重复派发或审批。
- 原性能目标待同条件实测。60 MB 大型 Transcript 的状态解析耗时 < 50ms、增量追加 < 5ms；长文本与 `/slash` 命令经 `ensureSubmitted` 投递零静默丢失；闲置休眠、2MB 驻留与 PTY 配额归档（独立 `room` 原因）无死循环且可无损唤醒。

## 已确认决策（2026-12-27 用户拍板）

- **`homecli.ai` 严格只走 AI CLI / `herdr-core`**：任何档位（包括 `fast` / `utility` / `primary`）均严禁在 HomeCLI 内绕开 AI CLI 直连外部 LLM HTTP API 端点。低延迟需求通过 HomeCLI 内部的温热隔离只读 CLI 会话复用、轻量 CLI 模型路由及调用侧超时/熔断来保障，保持全仓单一 AI 执行范式。
