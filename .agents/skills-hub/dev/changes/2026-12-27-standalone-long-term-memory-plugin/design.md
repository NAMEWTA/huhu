# 架构设计：独立长期记忆插件（`plugins/memory`）与旧知识模块清除（C3）

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

本轮仅规划。页面与状态定位以走查记录为准，未确认的界面不进入实施。

## 问题

Huhu 旧版知识库（塞在 `plugins/notes` 里的 `knowledge/` + `wiki/`）存在四个根本局限：
1. **耦合过深**：46 个 `knowledge.*`/`wiki.*`/`memory.*` 能力与笔记编辑器、Kernel 门禁、Automations 回执、Versioning 同步特判及自建 `model-transport.ts` 缠绕在一起，改一处牵全身。
2. **记忆不会自然“生长”**：缺少 Alma 那样围绕真实长生命周期打磨的“提取 → 语种锁定 → 两阶段去重 → 临时记忆清理 → 生物睡眠巩固 → Wiki 蒸馏”完整闭环。
3. **仪式感重、不适配外部 AI CLI Harness**：外部 Agent 必须手动维护 5 步 `describe → context.get → context.check → search → read` 协议，无法像 `alma memory search / grep / add / people` 一样在 Bash 中随手检索。
4. **违背统一 AI 边界**：在插件里自带 HTTP 模型客户端，与 HomeCLI 统一 AI 底座冲突。

## 用法（调用者视角）

### 用法 1：外部 AI CLI Harness（Claude Code / Codex / Pi / AGY）以 CLI 模式消费外置长期记忆

```bash
# 按需获取记忆技能指南（Orca 式，不污染 .agents/skills）
huhu skills get huhu-memory

# 1. 启动/首轮按需拉取 Prompt-Cache 友好的紧凑引导上下文（USER.md + MEMORY.md + 截断今昨笔记）
huhu memory context --project /path/to/repo --json

# 2. 双层召回：语义/词法事实搜索 + 原文无损 grep
huhu memory search "发布流程和标签规范" --project huhu --limit 8 --json
huhu memory grep "v0.0.23" --since 2026-12-01 --json

# 3. 主动沉淀事实、人物档案或触发会话提取
huhu memory add "项目发布后不移动已发布标签，修正单列新版本" --durability permanent --project huhu --intent-key "ik_m1"
huhu memory people append "张三" "负责 Linux 发行与 CI 验收"
huhu memory ingest --session hc:t7 --json

# 4. 查看主题 Wiki、睡眠巩固与健康告警
huhu memory wiki search "架构" --json
huhu memory sleep preview --json
huhu memory stats --json
```

### 用法 2：`plugins/memory` 内部调用 C1 `homecli.ai`（零自建 LLM HTTP）

```ts
// plugins/memory 只注入 C1 的 HomecliAiService，严禁 import 任何 HTTP LLM 客户端
// 执行工作目录 cwd 固定为本插件的 Vault 持久化目录 <vault>/.huhu/memory/
// 默认 AI CLI 来自「设置 → 长期记忆」（与 HomeCLI 统一选择器，缺省继承 HomeCLI 默认）
const extraction = await ai.completeStructured({
  purpose: "memory.extract",
  operationRef: `mem-ext-${sourceId}-${cursorEnd}`,
  workingDirectory: memoryRootDir, // <vault>/.huhu/memory/
  targetOverride: settings.defaultAiCli,
  system: buildExtractionSystemPrompt(lockedLanguage, MEMORY_TIME_RULES),
  prompt: formattedTurnWindow,
  schema: ExtractionOpsSchema,
  profile: "utility",
  fallbackToPrimary: true,
  signal,
});
// 若 !extraction.ok：记录 extract_health 故障并直接返回，绝不推进 memory_extract_cursors！
```

## 形态

### 正交分层存储设计（Vault 人类可读层 × `node:sqlite STRICT` 索引与运行层）

```text
<vault>/.huhu/memory/               # 长期记忆唯一持久化目录（也是旁路 AI CLI 的执行工作目录 cwd！）
├── settings.json                   # 插件配置（含 defaultAiCli 与 HomeCLI 统一选择器、Embedding 档位、睡眠策略）
├── USER.md                         # 主人画像、稳定偏好与工作背景（100% 必见，不赌召回）
├── MEMORY.md                       # 人工/提炼的高价值长期备忘
├── daily/
│   └── YYYY-MM-DD.md               # 每日笔记（context 注入时今天截断 12,000 字、昨天 6,000 字）
├── people/
│   └── <name>.md                   # YAML frontmatter（跨平台 ID 链接）+ 结构化人物事实（防多人串台）
├── wiki/
│   └── <slug>.md                   # 睡眠巩固/手动蒸馏生成的主题 Wiki 页（带来源记忆 ID 追溯）
└── memory.db                       # Node 24 原生 node:sqlite STRICT 主事实与归档库（零原生 ABI 扩展！）

<vault>/.huhu/cache/memory/         # 可重建派生向量/分词缓存（不进 Git）
<userData>/memory/models/           # 全局共享本地 q8 Embedding 模型权重（跨 Vault 复用，不重复下载）
```

### `memory.db` 核心 Schema

```sql
-- 1. 活跃语义事实主表（前端列表严格按 created_at_ms DESC, id DESC 排序，防 updated_at 冻结假象）
CREATE TABLE memories (
  id TEXT PRIMARY KEY NOT NULL,             -- UUIDv7
  content TEXT NOT NULL,
  durability TEXT NOT NULL DEFAULT 'permanent' CHECK (durability IN ('permanent','temporary')),
  expires_at_ms INTEGER,
  namespace TEXT,                           -- 可空（全局）或 "<platform>:<userId>"
  project_scope TEXT,                       -- 归属项目规范根路径/名称（用于 +0.05 / -0.15 加权）
  source_kind TEXT NOT NULL CHECK (source_kind IN ('session','task','note','cli','mcp','manual','sleep_synth')),
  source_ref TEXT,                          -- 来源会话/任务/笔记引用
  importance REAL NOT NULL DEFAULT 0.5,
  access_count INTEGER NOT NULL DEFAULT 0,
  last_accessed_at_ms INTEGER,
  tags_json TEXT NOT NULL DEFAULT '[]',
  origin_anchors_json TEXT NOT NULL DEFAULT '[]', -- [{sourceId, messageId, sentAt, timeZone}]
  provenance TEXT NOT NULL DEFAULT 'user' CHECK (provenance IN ('user','derived','agent_summary')),
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_memories_created ON memories (created_at_ms DESC, id DESC);
CREATE INDEX idx_memories_scope ON memories (namespace, project_scope, durability);

-- 2. 可选向量表（SQLite BLOB 存 Float32Array + 进程内扁平缓存 embed_cache；维度随模型动态重建）
CREATE TABLE memory_embeddings (
  memory_id TEXT PRIMARY KEY NOT NULL,
  model TEXT NOT NULL,
  dim INTEGER NOT NULL,
  vec BLOB NOT NULL,
  updated_at_ms INTEGER NOT NULL
) STRICT;

-- 3. 全文倒排索引（同步维护，支撑无向量精准检索与混合打分）
CREATE VIRTUAL TABLE memories_fts USING fts5(
  memory_id UNINDEXED,
  content,
  tags,
  project_scope,
  tokenize = 'unicode61'
);

-- 4. 30 天软归档表（支持单条或按 sleep_run_id 完整回滚恢复）
CREATE TABLE memory_archive (
  archive_id TEXT PRIMARY KEY NOT NULL,
  original_id TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  original_created_at_ms INTEGER NOT NULL,
  original_updated_at_ms INTEGER NOT NULL,
  archived_at_ms INTEGER NOT NULL,
  archived_reason TEXT NOT NULL CHECK (archived_reason IN (
    'exact_dup','expired','similarity_merge','llm_merge','manual','delete_op'
  )),
  archived_by TEXT NOT NULL,                -- sleep_run_id | 'manual' | 'extract'
  merged_into TEXT                          -- 吸收它的幸存或新综合记忆 ID
) STRICT;
CREATE INDEX idx_memory_archive_by_run ON memory_archive (archived_by, archived_at_ms DESC);

-- 5. 生物睡眠巩固审计表
CREATE TABLE memory_sleep_runs (
  run_id TEXT PRIMARY KEY NOT NULL,
  started_at_ms INTEGER NOT NULL,
  ended_at_ms INTEGER,
  status TEXT NOT NULL CHECK (status IN ('running','completed','failed','cancelled')),
  trigger TEXT NOT NULL CHECK (trigger IN ('scheduled','catchup','manual','dry_run')),
  examined INTEGER NOT NULL DEFAULT 0,
  archived_exact INTEGER NOT NULL DEFAULT 0,
  archived_expired INTEGER NOT NULL DEFAULT 0,
  archived_similarity INTEGER NOT NULL DEFAULT 0,
  archived_llm INTEGER NOT NULL DEFAULT 0,
  synthesized_count INTEGER NOT NULL DEFAULT 0,
  wiki_updated_count INTEGER NOT NULL DEFAULT 0,
  error TEXT
) STRICT;

-- 6. 显式遗忘防复活墓碑表（防止重新扫描旧会话或从回收站还原把已遗忘事实重新提取回来）
CREATE TABLE memory_tombstones (
  tombstone_id TEXT PRIMARY KEY NOT NULL,
  content_hash TEXT NOT NULL UNIQUE,
  normalized_preview TEXT NOT NULL,
  reason TEXT,
  created_at_ms INTEGER NOT NULL
) STRICT;

-- 7. 提取游标与健康态表（严守 PM-474/549：未成功跑完绝不推进游标！）
CREATE TABLE memory_extract_cursors (
  source_key TEXT PRIMARY KEY NOT NULL,     -- 如 "homecli:<sessionId>" / "task:<taskId>" / "note:<path>"
  last_offset INTEGER NOT NULL DEFAULT 0,
  fingerprint_256 TEXT NOT NULL DEFAULT '',
  last_extracted_at_ms INTEGER NOT NULL
) STRICT;

CREATE TABLE memory_extract_health (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_error_code TEXT,
  last_error_message TEXT,                  -- 自动脱敏 URL 查询参数
  last_failed_at_ms INTEGER,
  last_succeeded_at_ms INTEGER
) STRICT;
```

### 目标目录结构

```text
plugins/memory/                             # 全新独立内置插件 @huhu/plugin-memory
├── huhu-plugin.json                        # id: "memory", title: "长期记忆", defaultEnabled: true, optionalDeps: ["homecli","automations","notes"]
├── package.json
└── src/
    ├── shared/
    │   ├── types.ts                        # MemoryRecord / SearchHit / SleepReport / PeopleProfile / WikiPage
    │   └── chronology.ts                   # 完整移植 Alma memory-chronology.ts（originAnchors / MEMORY_TIME_RULES / temporalDuplicateIdentity）
    ├── engine/
    │   ├── index.ts                        # 插件装配、注册左轨 Workbench RPC、注册 automations 计划、暴露 memory 服务给 AgentSurface
    │   ├── memory-db.ts                    # node:sqlite STRICT 库 + 全量导出独立接口（防 PM-505）
    │   ├── file-layers.ts                  # USER.md / MEMORY.md / daily(12k/6k截断) / people/*.md(YAML frontmatter) / wiki/*.md
    │   ├── embed-cache.ts                  # 扁平 Float32Array 内存缓存 + 三重水位线校验 + Alma 三档 Embedding（本地 q8 Worker / 远程 / 无向量）+ fillVectors 回填
    │   ├── local-embed-worker.ts           # 独立 worker_threads 本地 q8 Embedding（LRU=2、3m 空闲卸载、1200MB 低内存熔断、代理与 CA 透传）
    │   ├── words-rank.ts                   # 移植 Alma words.go：CJK bigram(1.0)+单字(0.3)+拉丁词干+IDF+停用词无向量降级检索
    │   ├── search-engine.ts                # 混合召回：Query Rewrite(1.5s预算+3次超时30m熔断) + 向量/词法/FTS5 + 项目加权(+0.05/-0.15) + 跨平台 linkedUserIDs + 原文 grep
    │   ├── formation.ts                    # 记忆形成闭环：多源采集 → 语种锁定(去代码/路径三级回退) → homecli.ai 提取 → 两阶段去重(0.3+AI) → 删除二次审核 → 临时清理 → 游标/健康更新
    │   ├── sleep-engine.ts                 # 三层生物睡眠：L1规则 → L2 Cauchy-Schwarz四段剪枝+Hub Defense(50 Kruskal)+Temporal Mediation+nearDuplicates(>=0.95) → L3 homecli.ai 综合+Wiki 蒸馏+PM-508 原子替换+30d归档回滚
    │   └── automations-plans.ts            # 向 plugins/automations 注册每日 03:00 睡眠计划与增量会话提取计划（零私有定时器）
    └── ui/                                 # 全新「长期记忆」工作台模块（遵循 design-system.md）
        ├── contributions.tsx
        ├── MemoryModule.tsx                # 记忆流（created_at DESC）· 检索演练 · 提取健康告警条
        ├── MemoryWikiView.tsx              # 主题 Wiki 页浏览、来源追溯与手动蒸馏触发
        ├── MemoryPeopleView.tsx            # 人物结构化档案与跨平台 ID 映射管理
        ├── MemoryFilesView.tsx             # USER.md / MEMORY.md / 每日笔记直观编辑
        ├── MemorySleepView.tsx             # 睡眠巩固 Dry-Run 预览、运行历史、30 天归档一键恢复
        └── memory.css                      # @layer modules, memory- 前缀
```

## 综合决策

- **为何用 SQLite BLOB + 内存扁平 `Float32Array` 替代原生 `sqlite-vec` C 扩展？**
  - Huhu `electron-builder.yml` 刻意设 `npmRebuild: false` 并采用 Node 24 原生 `node:sqlite`，彻底绕开原生 `.dll/.dylib/.so` 打包签名地狱（Alma PM-024）。个人长期记忆在 $10^2 \sim 10^4$ 条规模下，内存连续 `Float32Array` 精确暴力余弦扫描仅需 1–3ms，零近似召回损失，且自带三重水位线强一致缓存。
- **为何所有 AI 步骤走 C1 `homecli.ai`？**
  - 彻底遵守用户划定的插件边界，复用用户已配置的 AI CLI 订阅与隔离运行环境，删除 `packages/kernel/src/model-transport.ts` 与重复 API Key 配置。
- **为何把 Wiki 与旧 Knowledge 后期形成体系整体剥离出 `plugins/notes`（保留「知识库」原名）并重构为独立 `plugins/memory`？**
  - 原 `plugins/notes` 里的 `knowledge/`（47 文件）与 `wiki/`（18 文件，含 10 个 prompts 文件）全部属于“后期形成的 AI 加工物”（Wiki 编译、长期记忆与核心 L0、HomeCLI/Tasks 证据摄取、技能草稿、AI 知识作业与模型设置、5 步召回协议），与笔记编辑和文件档案资源职责完全不同。剥离后，`plugins/notes` 保持「知识库」原名，专注做好 Markdown 知识笔记编辑器与文件/档案资源；`plugins/memory` 专注成为外置长期记忆与 Wiki 蒸馏模块。
- **为何参考 Alma 采用“三档 Embedding（本地 `q8` Worker + 可选远程 `/embeddings` + 无向量 `words-rank` 降级）+ 扁平 `Float32Array` 缓存”？**
  - 兼顾隐私/零 API 成本（本地 `q8` 模型隔离在 `worker_threads`，杜绝主线程卡顿 1.7s、fp32 470MB 膨胀与低配机 OOM）、云端高维精度（OpenAI 兼容/Gemini/Ollama，显式探测网关嵌入列表不盲猜，防 PM-526）、以及零配置开箱即用（无向量照常存文本并用 `words-rank` + FTS5 精准检索，配置就绪后后台 `fillVectors` 自动补齐）。

## 接受的权衡

- **我们接受一次性删除全部旧 `.huhu/knowledge/` 与 46 项旧 `knowledge.*`/`wiki.*`/`memory.*` 代码与测试**（零兼容，不写旧 `.huhu/knowledge` 迁移器），换取整个仓库彻底摆脱 40+ 个过度复杂的 5 步协议与跨包特判。
- **我们接受参考 Alma 支持三档 Embedding 并始终保障无向量降级（`words-rank.ts` + FTS5）**，确保低内存主机（`< 1200 MB` 可用内存熔断本地加载）或未配远程 Key 时依然 100% 可用、自动 `fillVectors` 回填且零静默失忆。
- **我们接受把睡眠巩固和后台会话提取交由 `plugins/automations` 统一调度**，以 100% 遵守 `oxlint` `huhu-scheduling/no-private-periodic-timer` 规则并获得现成的发生日志与暂停/手跑体验。

## 考虑过的替代方案

1. **保留 `plugins/notes` 里的 `knowledge/` 代码并包一层 CLI 适配壳**
   - **拒绝理由**：直接违背用户“从旧知识插件完全独立并删干净”与零兼容要求，且旧 5 步 epoch 协议与自建 HTTP 客户端积重难返。
2. **仅做纯 Markdown 文件存储（不用 `memory.db`）**
   - **拒绝理由**：无法高效支撑两阶段去重、Cauchy-Schwarz 聚类、30 天软归档回滚、提取游标原子事务与毫秒级项目加权排序；采用“静态/精选层放 Markdown + 事实/索引/归档放 `memory.db`”兼得人类可读与数据库性能。

## 开放问题与风险

- **无向量模式下的 L2 聚类**：当用户未配置 Embedding 端点时，每日睡眠巩固自动执行 L1（精确去重+过期临时清理）+ 基于词法高重合度（`words-rank` Jaccard/IDF）的候选聚类交 L3 `homecli.ai` 综合，需在 T04 单测中覆盖无向量睡眠路径防止跳过 L3。
- **跨插件引用清理面较广**：T01 删除旧知识模块会触及 `packages/contracts`、`packages/kernel`、`packages/vault`、`apps/engine`、`plugins/notes`、`plugins/automations`、`plugins/versioning`，必须在整合分支一次性原子清理并检查已变更调用方与旧符号引用。

## 实施交接

01 先按旧业务清单核实删除与保留范围，02 接存储、检索。03 另取 C1.02 的授权历史和 C1.04 的单轮能力。04 接巩固与恢复，05 接 C2.05 后发布领域命令和独立视图。新旧记忆实现不共存。

[本模块计划](plan.md)与[总编排](../2026-12-27-huhu-next-architecture-program/plan.md)给出直接依赖和验证选项。[原型](prototype/index.html)对应的[走查记录](prototype-review.md)列出候选范围。本轮只准备这些材料。

## 谁说的话可以沉淀

C1.02 在授权历史投影中给出原始来源、说话人依据、轮次和时间。C3.03 在提取前排除来自模式的控制内容和不可归属的报告，不复刻 CLI 日志解析。优先使用原消息标识，身份不足时暂停该来源，不能用文案相同推断两人是同一个人。过滤结果与模型失败分开记录。提取模型自身的会话不得递归采集。

C3.03 只定义结案摘要的幂等消费与撤销样本，不反向依赖尚未交付的 Tasks。C4.05 在完成窗口结束并确认有效后接入真实事件，重启时先核对同一事件与撤销记录，消费方按原身份回读。`WRITTEN_BY_AGENT` 是辅助来源提示，不能替代[模型调用前的过滤](spec.md#协作来源与人工结案)。
