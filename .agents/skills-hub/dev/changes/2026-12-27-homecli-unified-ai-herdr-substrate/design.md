# 架构设计：HomeCLI 统一 Herdr 底座与跨插件 AI 执行接口（C1）

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

本轮仅规划。页面与状态定位以走查记录为准，未确认的界面不进入实施。

## 问题

当前 Huhu 中与外部 AI/CLI 交互的逻辑出现双重分裂：一方面，`plugins/homecli` 直接承载了工作台终端界面、多机 Space 管理、4 套受控任务驱动和仅限 `automations` 的 `promptSessions`；另一方面，旧知识库（`plugins/notes`）又绕开 HomeCLI 自己维护了 `KnowledgeModel` 与 `packages/kernel/src/model-transport.ts`。同时，`plugins/homecli` 对 `herdr-core` (`hc`) 的封装停留在基础终端桥接与 OSC 7501 监听，面对重度多窗格使用（数十至数百个会话、大体积 JSONL 日志、TUI 粘贴吞回车、关闭面板后重置 200 列、休眠壳内存与 PTY 耗尽、旋转标题 CPU 风暴）缺少工业级抽象。

我们必须遵守的边界约束：
1. `homecli` 是 Huhu 唯一接触 `herdr-core` 与 AI CLI 进程的模块，其他插件严禁直连 `hc`、严禁各自解析 CLI 日志或自建 LLM 客户端。
2. 遵循 `dev-huhu-mode` 纯净接入原则：不为外部 Agent CLI 安装全局 Hook，不随包分发 `hc`，不与 `plugins/ssh` 耦合。
3. 零兼容直接替换现有内部接口（如 `homecli.promptSessions`、旧 `homecli.runs.*` 碎片契约），一步到位。

## 用法（调用者视角）

### 用法 1：业务插件执行一次性结构化 AI 提示词（如 `plugins/memory` 提取记忆 / 睡眠综合）

```ts
import type { HomecliAiService } from "@huhu/contracts";
import { z } from "zod";

const ExtractionOutputSchema = z.object({
  operations: z.array(z.object({
    op: z.enum(["add", "delete", "person", "noop"]),
    content: z.string(),
    durability: z.enum(["permanent", "temporary"]).optional(),
    personName: z.string().optional(),
  })),
});

// plugins/memory 内部只声明消费 homecli.ai，完全不感知底层 herdr-core 协议细节
// workingDirectory 固定指向本插件的 Vault 持久化目录 <vault>/.huhu/memory/
// targetOverride 取自「设置 → 长期记忆 → 默认 AI CLI」（未单独指定时自动继承 HomeCLI 全局默认 AI CLI）
api.useService<HomecliAiService>("homecli.ai", (ai) => {
  const result = await ai.completeStructured({
    purpose: "memory.extract",
    operationRef: `mem-ext-${sessionId}-${cursorOffset}`, // 幂等键，支持对账不重复执行
    workingDirectory: memoryPersistDir, // 即 <vault>/.huhu/memory/
    targetOverride: memorySettings.defaultAiCli, // 可空：默认继承 HomeCLI 默认配置
    system: MEMORY_EXTRACT_SYSTEM_PROMPT,
    prompt: turnTranscriptChunk,
    schema: ExtractionOutputSchema,
    profile: "utility",          // 按 HomeCLI AI 路由选择轻量/主 AI CLI 档位
    workspaceScope: { readOnly: true },
    timeoutMs: 30_000,
    fallbackToPrimary: true,     // 轻量目标不可用或失败时自动回退到主 AI CLI（防 PM-474 静默失败）
    signal,
  });
  // result = { ok: true, data, provider, model, durationMs, usedFallback, rawText }
  //       或 { ok: false, reason: "unavailable" | "timeout" | "schema" | "cancelled" | "provider_error", retryable, message }
});
```

### 用法 2：`plugins/tasks` 执行四维多机受控任务、提问作答与实时 Steer

```ts
import type { HomecliExecutionService } from "@huhu/contracts";

api.useService<HomecliExecutionService>("homecli.herdr", (exec) => {
  // 1. 查询指定主机的 Space / CLI / 可续接会话 / 原生历史候选
  const targets = await exec.listTargets({ machineId: "gpu-01", spaceId: "sp_huhu" }, signal);

  // 2. 启动或续接任务运行（自动固化输入指纹与幂等 dispatchId）
  const run = await exec.dispatch({
    dispatchId: "dsp_01J...",
    target: {
      machineId: "gpu-01",
      spaceId: "sp_huhu",
      provider: "codex",
      model: "gpt-5.4",
      profile: "workspace-write",
      session: { mode: "new", worktreeMode: "new_worktree" },
    },
    prompt: taskPrompt,
    taskMcp: optionalScopedMcpGrant,
  }, signal);

  // 3. 统一响应：屏蔽 native_deferred 问答、normal 续跑与运行中 Steer 的底层协议差异
  await exec.respond({
    dispatchId: run.dispatchId,
    mode: "auto", // "answer" | "steer" | "continue" | "auto"
    text: userReply,
    optionIndex: selectedOption,
    operationRef: replyId,
  }, signal);
});
```

### 用法 3：工作台订阅统一的 Herdr 拓扑增量与终端视图

```ts
// 浏览器/桌面/远程移动端通过 /ws/events 接收增量快照（upsert/remove/order + seq），
// 关闭终端面板时自动进入 ParkedHolds 保持列宽，打开时无感接管，零 200 列折行灾难。
```

## 形态

### 总体六层模块化结构

```text
packages/contracts/src/
├── homecli-ai.ts          # HomecliAiService 契约、AiProfile、StructuredResult、失败原因枚举
└── homecli-execution.ts   # HomecliExecutionService、ExecutionTarget 四维模型、SnapshotDelta 协议

packages/herdr-client/src/
├── client.ts              # 升级：多候选 socket 发现 + 9B 二进制复用帧 + Credit 流控 + PAINT_END(\x1b[?9001)
├── keys.ts                # 新增：DECCKM 模式探测 + RAW_KEYS 绕开 3s 按键防抖 + consoleLines(Alt+Enter)
├── aqua-health.ts         # 新增：macOS Aqua GUI 会话校验与退役 holder 检测
└── frames.ts              # 既有二进制帧编解码

plugins/homecli/src/engine/
├── snapshot/
│   ├── core-snapshot.ts   # 统一 Workspace→Tab→Pane 拓扑投影 + hc: 前缀路由 + 15s 离线宽限
│   ├── snapshot-delta.ts  # 列表级 upsert/remove/order + 连续 seq 增量生成器
│   └── spinnerless.ts     # 剥离 Braille/旋转标题符，纯动画变更节流至 1000ms
├── transcript/
│   ├── lines-back.ts      # 2MB 尾向分块倒序扫描 + 32MB 单行跳过 + 256B 指纹防重写增量读 + 8192 LRU 缓存
│   ├── status-arbiter.ts  # 三层真相仲裁：屏幕弹窗(blankHcNotes屏蔽引用) > Transcript 步态 > Core 状态
│   └── prompt-parser.ts   # Claude/Codex/Pi/AGY 屏幕提问/审批/选择器/配额菜单解析
├── delivery/
│   ├── submit.ts          # 清草稿(\x15\x0b) + 避弹窗 + 斜杠直敲(200ms) + ensureSubmitted(1500ms+3次补敲)
│   └── hold-park.ts       # ParkedHolds (LRU 32) 列宽泊车 + ViewHold 移动端软键盘临时借用
├── lifecycle/
│   ├── sleep-manager.ts   # Active → Sleep(keptFlags 白名单清洗) → 60s carry() 无闪空唤醒
│   ├── rest-shell.ts      # 休眠 30m 原地 exec 2MB 驻留脚本 + OSC 7577 恢复钩子（保 PID/PaneID）
│   └── pty-room-guard.ts  # 系统 PTY 余量守卫（预留 max(max/5, 96) / Win 40 上限）+ 独立 reason="room" 归档
├── ai/
│   ├── ai-service.ts      # 实现 HomecliAiService：无头受控单轮执行、超时/熔断、宽容 JSON 解析、主备兜底
│   ├── ai-routing.ts      # 统一 AI 路由设置（utility 轻量目标 + primary 主目标，支持按 Vault 配置）
│   └── json-repair.ts     # 剥离 Markdown 围栏与尾随文本的宽容结构化提取 + Zod 严格校验
├── execution/
│   ├── execution-service.ts # 实现 HomecliExecutionService：整合受控驱动、四维目标、对账、统一 respond
│   ├── remote-mesh.ts     # hc 多机网格 + 纯 POSIX lookScript 进程/锁探测 + 4MB 分片 Transcript 镜像
│   └── multi-worktree.ts  # 单仓 + 多仓父目录协同同名分支 Worktree（1 分钟跳过重复 fetch + STEP 进度）
└── index.ts               # 注册 homecli.ai / homecli.herdr 服务与左轨 Workbench RPC
```

### 核心不变量与接口深度评价

1. **接口深度**：全仓其他插件面对 `homecli` 只需依赖 2 个极窄的 TypeScript 接口（`HomecliAiService` 4 个方法 + `HomecliExecutionService` 7 个方法），隐藏了以下全部复杂度：10+ 种 CLI 探测与版本指纹、二进制流控帧、60MB 日志倒序扫描、TUI 吞回车重试、三级休眠唤醒、macOS 钥匙串 Aqua 自愈、远端 4MB 分片镜像、以及 4 套受控 helper 协议差异。
2. **关键不变量**：
   - **不变量 I1（输入可靠投递）**：对交互终端发送消息必须经过 `ensureSubmitted` 验框；3 次补敲仍滞留输入框时**必须返回明确错误 `not_submitted`**，绝不假报成功。
   - **不变量 I2（归档原因隔离，防 PM-511）**：PTY 腾挪归档使用独立原因 `reason: "room"`，绝不复用任何自动重开语义，且状态从 `sleeping` 迁至 `archived` 时在单次原子提交中清理 `sleeping` 集合。
   - **不变量 I3（退避让出队列，防 PM-510）**：休眠扫描与健康巡检队列对**任何类型失败**（不仅是 busy）均施加指数退避，防止个别异常窗格霸占全部扫描名额。
   - **不变量 I4（发送前对账防双发）**：`HomecliAiService` 与 `HomecliExecutionService` 保留 Huhu 现有的幂等 `operationRef`/`dispatchId` 对账机制，网络未知时先 `inspect` 再决定是否重试。
   - **不变量 I5（结构化输出安全）**：`completeStructured` 必须在 Zod Schema 校验通过后才返回 `ok: true`，绝不将未校验文本或模型幻觉字段泄漏给上游存储层；失败时完整透出结构化失败原因与是否可重试，支撑 C3 的零静默失忆保证。

## 综合决策

我们以 **“Alma 六层 Herdr 虚拟化架构 + Huhu 现有受控驱动与纯净接入纪律”** 为融合基础：
- **吸收自 Alma**：二进制帧重绘哨兵 `\x1b[?9001`、2MB 尾向分块倒序扫 `LinesBack`、三层状态仲裁、`submit.ts` + `ensureSubmitted`、三级资源治理（Sleep → 2MB Rest Script → PTY Room）、`keptFlags` 白名单清洗、`60s carry()`、`ParkedHolds`、`spinnerless` 1000ms 节流、列表级 `snapshot_delta`、以及远端 `lookScript` 4MB 分片镜像。
- **保留自 Huhu**：只连接宿主官方 `hc` 不随包分发、4 套隔离受控驱动（不触碰用户全局 `~/.codex`/`~/.claude`）、幂等输入指纹与 `inspect` 对账、以及 `homecli` 与 `ssh` 严格隔离。
- **拒绝自 Alma**：拒绝全局注入 Claude/Codex `PreToolUse` Hook（违背 `dev-huhu-mode` 纯净接入）；拒绝重写 Go 后端（Node 24 + `node:net` + `Buffer` 零拷贝分块扫描已足够满足个人单机/多机场景，保持纯 TypeScript 栈一致性）。

## 接受的权衡

- **我们接受 `homecli.ai` 单次 CLI 无头调用冷启动延迟略高于直连 HTTP API（约 0.8–2.5s）**，且**严格不引入任何直连 LLM HTTP 端点**，以换取全仓零重复 API Key 管理、直接复用用户本机/远端已登录的 AI CLI（Claude Code / Codex / Pi / AGY）与统一的 `herdr-core` 隔离执行边界；同时在 `ai-routing.ts` 提供温热复用只读会话池（仅限无状态只读提示词）与按档位选择更轻量 CLI 模型来优化高频短请求延迟。
- **我们接受在 Node 24 中用 TypeScript 实现 `LinesBack` 分块倒序读与进程探测（而非 Go `sysctl` 原生绑定）**，以换取跨 Windows/macOS/Linux 零原生 ABI 编译包袱与单语言可维护性；通过 8192 LRU 缓存、2MB 尾块读取与 30s 休眠窗格降频控制 CPU 占用。
- **我们接受将 `homecli.promptSessions` 直接替换为统一的 `homecli.ai` / `homecli.herdr`**（零兼容），要求同批调整 `plugins/automations` 调用方，换取彻底消除只给单一插件开后门的脆弱设计。

## 考虑过的替代方案

1. **方案 B：在 `packages/kernel` 中保留独立 `ModelService`（HTTP OpenAI/Anthropic 网关），`homecli` 只管交互终端**
   - **拒绝理由**：用户明确要求以 HomeCLI 统一承接所有插件的 AI 提示词调用；独立 `ModelService` 会迫使用户在 Huhu 里重复维护一套 API Key、计费与模型配置，同时割裂了「终端里用的 AI CLI」和「后台任务/记忆用的 AI」，在边界上形成两套并行 AI 基础设施。
2. **方案 C：直接在每个业务插件中自行调用 `herdr-core` 或启动 `claude -p` / `codex exec` 子进程**
   - **拒绝理由**：会导致每个插件各自重复实现二进制发现、PATH 修复、凭证隔离、进程树清理、超时取消与输出解析，一旦某个 CLI 升级参数格式全仓处处爆雷，彻底破坏模块边界。

## 开放问题与风险

1. **轻量高频调用延迟治理（已确认严格走 AI CLI / `herdr-core`）**：用户 2026-12-27 明确要求 `homecli.ai` 严格只走 AI CLI / `herdr-core`，不引入 HTTP LLM 旁路。对于 C3 长期记忆 Query Rewrite 等 `1.5s` 硬预算场景，在 `ai-service.ts` 通过**温热只读 CLI 会话池**与快速 CLI 模型档位压低延迟，并配合调用侧超时即降级原话检索 + 连续 3 次超时休眠 30 分钟熔断，确保绝不拖慢用户检索体验。
2. **Windows PTY 与休眠脚本差异**：Windows ConPTY 不存在 POSIX `exec /bin/sh`，因此 Windows 侧跳过 2MB `rest-shell.sh` 阶段，直接采用「休眠上限 40 个 → 超限触发 `reason: "room"` 归档」策略（与 Alma `ptyroom.go` 一致），需在 Windows 实机验证 ConPTY 回收无句柄泄漏。

## 实施交接

01 统一 Herdr 协议与快照，02 在此基础上提供历史和投递，03 用其状态处理休眠与恢复，05 接多机与会话。04 取得 01 的输入后即可独立交付单轮 AI，无须等待 03。`packages/contracts/src/homecli-ai.ts` 与 `homecli-execution.ts` 分别归 04、05，核对 C3、C4、C5 的实际消费者。

[本模块计划](plan.md)与[总编排](../2026-12-27-huhu-next-architecture-program/plan.md)给出直接依赖和验证选项。[原型](prototype/index.html)对应的[走查记录](prototype-review.md)列出候选范围。本轮只准备这些材料。
