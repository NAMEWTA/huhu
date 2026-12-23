# t1ht · A12 S6/S7 跨恢复诊断（暂停交回）

**四条反例在固定源码上均可达，优先处理第 1 条误写。** 以下是静态推演和建议夹具，未实跑。按用户暂停指令交回。

Windows，2026-12-23。先查 `git status --short --branch`，主检出 main 领先 3，已有编排清单与任务、回执改动。核过 `HC_TERMINAL_ID=t1ht`、`hc ls --all`、topic、manifest、根 AGENTS、dev-debug、A12/K12、A07 及 [首审](../t1hp/report01.md)、[前次诊断](../t1hn/report03.md)、[实施回执](../t1gw/report06.md)、[复审](../t1hp/report07.md)。产品仅用 `git -C D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1 show <SHA>:<路径>`，未读槽内在途修改。下文行号取 `531d26c63b48ca8096bf6e5ee3c20b880aa52694`。D、R 分别为 `plugins/tasks/src/engine/task-deletion.ts`、`task-recovery.ts`，P 为 `plugins/tasks/test/service.test.ts`，V 为 `packages/vault/src`。首轮 `b393e917b6042b9c7dab9ca34b4ded5ef2734da5` 的 D 62–64、357–361、479–508、591–618 已有仅看实体、仅分类校验选中版本和跳过已清项的限制。

## 1　S6　重现文件仍进写集 · 阻断

沿 P 2136–2147，普通 C、依赖 C 的 B 按 C、B 批删。两条 removed 落盘后，仅把移走的 B 改标题放回原路径，保留 ID 和依赖，保存这份新字节。D 123、346–350、570–575 已记住 C 的后续 B，又把 B 转为 uncertain。D 409–420 只在找不到实体时查同批删除项，唯一 B 反而通过。D 371–375 只对分类检查选中版本，故 D 576–630 用新 B 的版本制补丁，V/semantic/repository.ts 354–380 的条件写也能通过。D 640 再比旧版本已经晚了。

**建议**　在 verifyDependents 取写入目标前按同批 ID、路径双向核对。只排除 removed 且复查确实缺失者。重现、attempting、uncertain 或身份不符时阻断相关清边，不能静默跳过再核销 C。断言重开仍待核实，B 字节不变，C 未清，B 在场拒绝核实，移走并按原号显式核实后才完成，回收共两次。补同字节重现对照。保留唯一、可写且版本可证的待永久确认项清边，按已提交的前后版本推进 cleanupVersion，旧确认失效后重新确认（D 42、479–484、637–643，P 1329–1427）。

## 2　S6　证明释放后恢复旧边 · 高

P 2171–2204 首次 resume 已释放 C 的证明，A 仍 uncertain。在 2197 前将 2129 保存的 B 原文改标题写回，再按原号核实 A。D 553–559、573–580、647–666 只过滤和核销 A，可带着 C 返回 complete。P 2610–2616 的注入早于消费。分类版沿 P 2274–2289 的 lost，重开见 A 重现后还原 B 旧边，移走副本再核实 A。D 296–299 保留 cleaned，此时甚至没有待清项。查磁盘和 readCurrent 的 prerequisiteIds，缺失前置不会出现在 `shared/dependency-index.ts` 23–30 的 edges。

**建议**　分开已提交的事实和当前残边。先按原 cleaningIds 消费保留证明，再处理新增核实。仅原操作尚未结束且跨恢复时，在无待清项早退前复查所有已确认移除项的缺失和实际后续。按当前唯一可写原件合并差异，每个文件只补一次，保留外改标题与其他依赖。补写前持久化确切范围和待核实状态，避免全 cleaned 时中断丢入口。不得整批重置 cleaned、重发删除事件、重写已退休标记或回扫历史完成单。验收应无 A、C 残边，回收仍两次，分类版一次。无残边时零补丁，补写再丢回执只认该次证明。

## 3　S6　字段无效的声明藏住依赖 · 高

沿 P 2394–2405、2608–2627，在首次取图前让原 B 保留 C 并改为 `status: invalid`，另放一份同 ID、无边的合法 B。V/semantic/repository.ts 101–110、154–176 先分出带 entityId 的 INVALID_SCHEMA，有效 B 独自入图。D 380–399、423–436 记不到边且只查 ID_CONFLICT，普通 C 可回收并零步核销。移走合法副本、只修 status 即可见残边。

**建议**　复用 D 423–436，仅对核盘结果中 ID_CONFLICT 和带可信 entityId 的 INVALID_SCHEMA 按路径读声明，复核 YAML、huhu.kind/id 和直接引用。相关则回收前 conflict、零回收、两份字节不动，晚到则保留原号待核实。异常文件只作阻断证据。去掉该引用的对照应放行，已知路径不可读仍须阻断。

## 4　S7　冲突副本占用目标子树 · 高

沿 P 2214–2249 的 unrelated，在分类发布前只复制一次分类外 other，只改副本 folderId 为目标或其子分类。两份均退出 entities。D 700–729 只查原删除项 A，D 72–75 与定稿均看不到新增成员。树可被删，移走外部原件后副本分类悬空（engine/service.ts 171–194），未推断任务文件被删。

**建议**　共用第 3 项声明读取，预览、实际计划、提交、逐步发布和定稿按原 folderIds 查归属，原任务数为零也查。定稿时树已发布，直接用原子树 ID 集。歧义未解保留原号待核实，树不写或回滚，两份字节不动、无分类删除事件。解冲突后若仍有新成员或树版本改变，保留 folderConflictReason 走重新预览，不能代删。两份都在外部应放行。已提交树有证明仅补记，回滚失败保留外改与冻结（D 680–740，R 43–56、100–110）。

## 共用边界与未验

- 复用 D 201–224、276–315 的原主体、原 operationId、原能力复核和显式 verifiedRemovedIds。未知调用先按原 intentKey 查回执并查 tasks.deletions.list，禁止换键重发。工作台继续恢复、永久确认和重新预览分开（`ui/TaskOrganization.tsx` 46–78、286–355、443–504、606–618，`packages/kernel/src/dispatcher.ts` 278–312、372–388）。
- 沿用 snapshotForWrite / inspectTasks 的同次核盘结果，不按后续逐个重扫，不信监听或 mtime。零步仍查残边。多步沿 D 603–630 按发布进度核对前后版本。prepared / needs_attention 先走 recoverStep，未能回滚不覆盖。committed 按原范围记进度，先保存消费标记再释放证明（D 538–567、663–666，V/operations.ts 462–477、535–558、811–846）。
- 已读主检出 A12-r6/25-final.log，实施者当时 service 单文件 121 通过，不能证明以上四项。本人运行验证 0，未做故障注入、真实系统回收、进程重启、工作台联调或性能复测。暂停时尚未实证补写再次中断、回滚失败后再恢复和外部并发替换。仅写本报告，未改产品、测试、Git 状态或协调清单。
