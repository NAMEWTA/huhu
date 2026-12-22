# task01.md 对 Change 2026-12-22-product-perfection-overhaul 全套 12 份文档执行对抗性审查

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-perfection-doc-review`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-perfection-doc-review\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-perfection-doc-review\manifest.tsv`
- terminal_address — `t1gk`
- 身份核对 — 本机 Windows Herdr Core `wta`（`346bd5608735e3fcb27f9d01f5c8008e`），本地 ID `t1gk`（`codex-perfection-review`）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-perfection-doc-review\t1gk\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-perfection-doc-review\t1gk\report01.md`
- 业务票据和验收 — 所属 Change：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\`（研究与设计阶段，尚无实施票据）
- Lead 回告方式 — 外部 Lead（无 `HC_TERMINAL_ID`）；请严格将完整回执发布至上述 `report01.md` 并在终端输出最终总结与文件绝对路径后停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 无（首次派发）

## 目标与输入

### 用户的原始目标要求（必须作为最高评判尺度）
> 作为顶尖的产品设计大师（极佳的审美、产品交互设计能力），同时对性能、架构、拓展、代码边界、目录架构都有极其严苛的要求，在保证产品运行丝滑流畅、**功能没有减少**的情况下，对性能压榨到极限，同时也对代码规范、目录规范有极高要求，对代码未来的可维护、拓展性有近乎变态的追求。全面深度查看审查当前项目的全部代码，在当前功能的前提下打造全方位完美产品（审美、交互、UI 设计、细节、性能、稳定性等），让任何人只要打开该软件就被吸引，并且不会因为任何细节或功能问题丢弃。先形成超级完整详细的文件文档，随后进入 `dev-prototype` 原型确认。

### 待审查的 12 份文档（全部位于 `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\`）
1. `README.md`
2. `brief.md`
3. `breakthrough.md`
4. `ui-audit.md`
5. `design-system-v2.md`
6. `motion-and-microinteractions.md`
7. `plugin-experience-blueprint.md`
8. `performance-engineering.md`
9. `architecture-and-code-audit.md`
10. `spec.md`
11. `decisions.md`
12. `roadmap-and-prototype-plan.md`

### 对抗性审查要求（请毫不留情、以真源码为唯一裁决依据）
请扮演**极端苛刻的首席系统架构师 + 顶尖产品设计总监 + 敌对代码审稿人**，通读上述 12 份文档以及 `AGENTS.md`、`.agents/skills-hub/dev/notes/context/{design-system,workbench,knowledge-editor,mcp-gateway}.md` 和关键源码，重点从以下 **7 个对抗维度**展开真刀真枪的核验与挑刺：

1. **事实与源码引用核验（抓幻觉 / 抓过时 / 抓误判）**：抽检并核实文档中所有关键 P0/P1 声称（如 Desktop 未压缩 9.58 MB、`VaultWatcher.start(withHash=true)`、`KnowledgeAccessGate.guard()` 7–8× 调用、`SearchIndex` 每次重建 FTS5、`ActionMenu` 140ms 延迟、Rail 展开 60fps Reflow、Mail 发信丢粗体和链接、Safe 改主密码无二次确认、Versioning `HUHU_INCLUDE` 漏同步 Ledger/MCP、`@huhu/ui/git-history` 反向依赖、46 死类/61 僵尸重复基线、7 死主题变量等）是否 100% 属实？有没有夸大、误读上下文、把已有保护机制误判为 Bug、或引用错误的文件/行号/符号？
2. **功能零缩减与既有硬约束冲突核验**：文档中提出的每项改造（3 层 Chrome 降维、悬浮 Rail、状态栏静默化、单构建前端、SQLite WAL、修订号缓存、关闭 `refetchOnWindowFocus`、移除双份 `AppMenuButton`、`content-visibility: hidden` + LRU 等）是否暗中破坏了 HUHU 的某项真实功能、无障碍契约、安全不变量（如单写者锁、Windows 原生窗控 `HTCLIENT`、只读库保护、撤权即时生效、备份原子一致、触摸密度 44px、`homecli` 与 `ssh` 隔离、OK 编辑器样式碰撞守护、零兼容直替规则）？
3. **架构方案可行性与“纸上谈兵”陷阱核验**：
   - `desktop` 与 `web` 单份共享构建在 Electron `huhu-app://` 与 Web 独立服务部署（含 Linux server 包）下是否真能无痛成立？有何隐藏障碍？
   - `PlanDatabase` 切 WAL、Ledger 派生 SQLite、`IdempotencyStore` 迁 SQLite、持久化 FTS5 在只读 Vault、临时目录回退、Windows 文件锁、备份导出与崩溃恢复下有哪些未写明的真实坑？
   - `@huhu/plugin-sdk` 与 26 上帝文件拆解是否存在循环依赖、过度抽象或与 Cordis/Vite 静态分析冲突的问题？
   - `dev-ui-motion` 12 类动效落位是否有过度炫技、高频干扰、性能隐患或与既有 `check-ui-authors.mjs` / `theme.test.ts` / `vendor-overrides.css` 冲突之处？
4. **遗漏的重大盲点**：以“让任何人打开就被吸引、不会因为任何细节弃用”的标准，这 12 份文档有没有漏掉真正关键的体验痛点、跨平台坑（Windows/macOS/Linux）、Electron 安全/性能坑或架构盲区？
5. **12 份文档之间的内部自相矛盾**：检查指标数字、文件清单、零兼容边界（特别是 Ledger 存储 / Safe 格式 / 外部插件）、Wave 依赖顺序、`decisions.md` Q1–Q8 与 `design-system-v2.md` / `roadmap-and-prototype-plan.md` 之间是否存在打架或预设前提冲突。
6. **进入 `dev-prototype` 原型阶段的前置就绪度评估**：在马上要生成全部 `dev-prototype` 交互原型之前，哪些设计细节必须先在文档里补齐/修正，原型才不会方向跑偏、遗漏状态或违背真实架构约束？给出明确的 **GO / CONDITIONAL-GO / NO-GO** 判定与逐条必改清单（Blocker / Major / Minor 分级）。

## 读写范围与产物

- 可读范围 — 整个仓库 `D:\Document\code\huhu`（只读核验源码、构建配置、样式、测试与 `.agents/skills-hub/dev/` 资料）
- 可写业务范围 — **仅允许写入以下两个文件**：
  1. 完整对抗性审查报告：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\adversarial-review-codex.md`
  2. 执行回执：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-perfection-doc-review\t1gk\report01.md`
- 禁止改动 — 严禁修改任何产品代码、测试、配置文件，也不要直接编辑现有的 12 份 Change 文档（由 Lead 审核后统一修订）；严禁再启动子 agent 或跑重负载构建/测试。
- 预期产物 —
  1. `adversarial-review-codex.md`：包含总体裁决（GO / CONDITIONAL-GO / NO-GO）、事实抽检核验表（逐条标明 Verified / Partially Inaccurate / False + 真源码证据）、分级缺陷清单（Blocker / Major / Minor，每条含定位、冲突证据与明确修正建议）、原型阶段必补约束清单。
  2. `report01.md`：按约定格式填写完整并采用安全方式发布（先写临时稿再原子发布，绝不留半成品）。

## 验收与验证

- 每一条指出的问题必须附真实文件路径、行号/符号或具体文档段落，不得空泛泛论。
- 运行附件 — 无。

## worker 执行约定

1. 读 `topic.md` 和 `manifest.tsv`，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。
2. 先查 `report01.md`，无终稿且 `manifest.tsv` 当前行匹配为 `active` 时开始执行。
3. 严禁启动子 agent，严禁跑全量构建/测试/E2E。
4. 先完整写完 `adversarial-review-codex.md`，再在 `report01.md` 同目录写临时稿并安全发布终稿 `report01.md`。
5. 发布后在终端打印审查结论摘要与两个产物的绝对路径，随后停止等待 Lead 下一步指令。

## 完整报告格式（`report01.md`）

```markdown
# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-perfection-doc-review
- terminal_address — t1gk
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-perfection-doc-review\t1gk\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-perfection-doc-review\t1gk\report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出交付位置、核验的代码提交基线、核心裁决与发现统计>

## 阻碍与接续

<无阻碍写无；否则给出阻碍与恢复条件>

## Lead 验收

<worker 留空>
```
