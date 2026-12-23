# t1hp · A12 S6/S7 独立复审

**REQUEST_CHANGES。** 上轮的后续双副本和分类回滚后丢失恢复入口已有针对性修复。仍有四条可达路径，最严重的一条会修改已被本次删除标为待核实的重现文件。以下反例均为固定源码推演，未在本机执行。

## 审查依据

2026-12-23，Windows，`HC_TERMINAL_ID=t1hp`。先执行 `git status --short --branch`，主检出 `main...origin/main [ahead 3]`，已有 manifest、t1gw/report06 和本任务单改动。核过主检出 topic、manifest（t1hp task07.md active）、根 AGENTS、dev-review、A12 原票的读模型、条件写和恢复要求、[report01](report01.md)、[t1hn/report03](../t1hn/report03.md) 与 [t1gw/task06 第 3 项](../t1gw/task06.md)。客户端调用按 zh-modern-web-guidance 做了 `search "confirmation modal dialog"` 和 `retrieve dialog,accessibility,html`。

两轴同用 `git -C D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1 diff a26caaf8a..531d26c63b48ca8096bf6e5ee3c20b880aa52694` 和固定 `git show`。目标单亲为 `a26caaf8a6b257b514b742a3bbd517b1f0281915`。只审四文件差异及直接调用，不含活动树。下文 D 为 `plugins/tasks/src/engine/task-deletion.ts`，R 为同目录 `task-recovery.ts`，P 为 `plugins/tasks/test/service.test.ts`，V 为 `packages/vault/src`。

## 规格

### 1. S6 · Blocker · 同批已移除的后续任务在原路径重现，待核实期间仍会被改写

沿 P:2136–2147 的记录写后钩子，改用普通任务 C 和依赖 C 的 B，按 C、B 批删。两次回收均成功、两条 removed 落盘后，把 B 的移走副本另存回 B 原路径，保留 ID 和前置 C，改标题作为外部版本的标记。只放回一份。

- D:335–351,553–575 发现 B 重现，将 B 改成 uncertain，C 仍属已确认移除。C 的 dependents 中已经有 B 的 ID 和路径。
- D:409–420 只在找不到实体时检查对应删除项。现在能找到唯一的 B，路径也相符。D:371–376 仅为分类删除检查所选版本，批删通过。D:576–587,603–630 以重现文件的**新版本**生成并验证补丁。V/semantic/repository.ts:354–380 的条件写因此也能通过。结果是 B 仍待核实，磁盘上的前置 C 和 updatedAt 已被修改。
- 应在选择补丁目标前核对同批删除结果。已移除后重现、身份未决的条目不得作为普通后续写入。断言恢复期间重现文件逐字节不变、C 未被错误核销、保留原号，移走并明确核实后可完成，回收总数仍为两次。保留未移除且可核实的永久确认项正常清边与更新确认的能力。

### 2. S6 · Major · 已消费证明后，原操作未结束期间恢复的依赖会漏清

沿 P:2171–2204，首次 resume 已消费 C 的证明，A 仍待核实，B 仍冻结。就在第 2197 行前，外部同步把第 2129 行保存的原文写回 B，另改标题。此时 B 又含 A、C。再按原号核实 A。

D:659–666 已持久化 C.cleaned 并释放证明。D:291–315,553–580,647–659 下一次只处理未清的 A，从当前 B 过滤 A 后仍留下 C，核销时也只检查 A。D:232–244 可以返回 complete，B 解冻，原文件仍指向缺失的 C。`shared/dependency-index.ts:23–30` 的 edges 会隐藏缺失前置，须查原字节和 prerequisiteIds。P:2610–2616 的 residual 注入在证明消费**前**，未覆盖该间隔。

分类也有同一窗口。沿 P:2272–2288 的 lost 例，在重开后恢复 B 的旧依赖，再移走 A 副本并明确核实。D:296–299 不清除已有 cleaned，D:553–559 可直接跳过清边。建议原操作完结前复核全部已确认移除项对应的原始依赖，发现残边时只补有证据的当前差异，保留外改标题，不重做回收、已生效的退休标记或无变化的补丁。

### 3. S6 · Major · 首次扫描时同 ID 的带边文件只有字段校验失败，仍可漏清

在 P:2533–2544,2608–2627 的 initial 例里，保留 B 原件指向 C，按 P:2394–2404 将其 status 改成 invalid。另一份同 ID 的有效 B 不含 C。两份 YAML 均可解析。V/semantic/repository.ts:101–110,154–176 将前者列为带 entityId 的 INVALID_SCHEMA，后者单独进入 entities，不产生 ID_CONFLICT。

D:380–399 从有效实体记不到这条边，D:409–435 没有已知 B 可调 uniqueTask，额外读取又只处理 ID_CONFLICT。普通 C 可被回收，零步清边直接核销。随后移走无边副本、仅修正原件 status，B 仍指向已删除的 C。建议对能核实任务 ID 且可解析的异常声明也检查是否直接引用本次目标。按 initial 标准应在回收前拦截，两个文件都不写，另设无关异常对照。

### 4. S7 · Major · 目标分类内新增的同 ID 冲突成员可绕过空分类检查

沿 P:2214–2226,2233–2249 的 unrelated 例，在分类步骤发布前，给分类外的 other 增加一份同 ID 的有效副本，**只把副本的 folderId 改成目标分类**。它与已回收的 A 不同 ID，也不占 A 的原路径。原版 unrelated 的所有副本都在分类外。

V/semantic/repository.ts:160–176 将两份都排除出实体列表。D:700–729 对诊断只核对原删除项 A，D:72–75 的预览和定稿均只从 entities 判定成员，分类树版本没变，分类可被删除并报 complete。移走外部原件后，保留下来的副本指向已不存在的分类，`engine/service.ts:171–173,193–194` 会报告分类问题并阻断派发。这里误删的是分类，未推断任务文件消失。

建议计划、发布和定稿时同时核对冲突声明的实际 folderId。涉及目标子树时保留树或回滚，原号可核实，两个副本字节不变，不发分类删除事件。分类外无关冲突仍应放行。此项是既有成员判断遗漏，不能归因于新增的提交证明。

### 已排除的原反例与调用链

- S6 两份有效后续在首次取图前即冲突时，D:423–436 读取两份声明，相关冲突在回收前落为 conflict。已知后续晚到双副本则由原 ID、路径、诊断和逐步版本检查挡住。D:553–567,600–666 按 cleaningIds 限定原证明，先持久化消费结果再释放。V/operations.ts:462–477,531–558,811–846,995–1014 防止覆盖未决记录，逐步回滚，保留未释放的已提交证明。P:2109–2205,2533–2652 覆盖零步、模板、多步第二次发布、定稿、丢回执和消费前残边。上述四项均未由这些断言排除。
- S7 回滚成功但首次保存 uncertain 失败时，R:43–56,99–110 与 D:232–245 共用判定。全部 removed 且 cleaned、无明确分类冲突、尚无 foldersRemoved 仍投影 needs_attention 并冻结关联项。D:538–544,680–740 在分类证明已提交时只补记，原树缺失且无证明时拒绝猜测。P:2272–2339 的 rollback 仅证明外改树字节、冻结和无删除事件，未演练排除回滚故障后再次恢复。
- `engine/index.ts:295–302,335–362,1442–1474,1617–1622` 与 `engine/service.ts:735` 将单删、批删、分类删除接入同一实现。D:201–224 核对原主体与原操作，恢复复核原能力。`ui/TasksModule.tsx:468–475,1417–1421` 取回记录，`ui/TaskOrganization.tsx:46–78,294–312,348–356,466–490,606–618` 支持取消、继续原删除、显式核实与独立永久确认。首次继续传业务 operationId，调用 intentKey 单独生成。`packages/kernel/src/dispatcher.ts:372–388` 对原意图复用结果，输入不符拒绝。未把 UI 模拟回执当作重启联调。

## 规范

**REQUEST_CHANGES，1 项。** 根 AGENTS「按行为验收改动」要求按原业务身份核实未知写，保护用户文件。规格第 1 项在同一记录已标明 B 身份未决时仍把该路径的新文件纳入写集，违反本单“无法确定不得重新写入”。与规格轴共用同一证据。其余三项计入规格。四个文件在授权范围内，R:15–39 直接使用严格的新内部记录，未见旧格式分支、双写、公开权限扩大或削弱原有断言。

## 既有实测与未验

只读主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r6/` 中实施者的 Windows 日志。共同命令前缀为 `pnpm --config.verify-deps-before-run=false exec vitest run`。下表服务文件为 `plugins/tasks/test/service.test.ts`，界面文件为 `plugins/tasks/test/tasks-module.test.tsx`。

| 原件 | 文件和筛选 | 实际结果 |
| --- | --- | --- |
| 17-red.log | 服务 `-t 'S[67]'` | 8 通过、10 失败、101 跳过，含混合清边、晚到冲突、lost、committed |
| 18-recovery.log、20-resume.log | 界面 `-t 'S7'` | 每轮 1 通过、116 跳过。第 2799–2824 行注入模拟记录，只验证首次继续与反馈 |
| 19-repair.log、21-service.log | 服务先筛 S6/S7，再跑单文件 | 18 通过、101 跳过，随后 119 通过 |
| 24-initial-red.log | 服务 `-t 'initial'` | 1 失败、1 通过、119 跳过，exit 1。initial 预期零回收，实际一次。initial-unrelated 通过 |
| 25-final.log | 服务单文件 | 121 通过、0 失败、0 跳过，exit 0。含两条混合、七条分类和十一条后续身份用例，initial 及其无关对照均通过 |

日志对应实施工作区各阶段，未独立证明每轮均运行于最终 SHA。按单未派发、未启动服务或任何验证。本次无自跑结果。四条反例未实测，真实系统回收、跨进程断电重启、外部同步及工作台端到端恢复仍未验。新建 TasksService 复用 deps 不能证明完整进程恢复。

规格 4 项，最高 Blocker。规范 1 项，最高 Blocker，与规格第 1 项重合。
