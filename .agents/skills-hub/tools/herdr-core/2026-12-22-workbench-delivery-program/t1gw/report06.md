# A12 第六轮实施回执

2026-12-23 · t1gw · Windows x64 / NTFS · Node v24.21.0 · Vitest 3.2.7

S1、S5、S6/S7 已分三次提交。按各目标用例最后一次运行去重，9 个定向文件中 158 项通过、2 项超时，另有 201 项未被筛选。两个超时入口均为启动完整 Engine 的集成夹具，不能据此确认 CLI 和 HTTP 端到端通过。三组格式检查通过。

## 范围与提交

- 原检出 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`，分支 `feat/a12-restricted-search-and-read-models`。开始前工作区干净，从 `f8ded41af28a91cd97f42f462066c60e561d04e4` 续作，到 `531d26c63b48ca8096bf6e5ee3c20b880aa52694`。逐次核对暂存文件、提交前后 diff --check、暂存树与提交树一致。累计 24 files changed, 1124 insertions(+), 132 deletions(-)。
- 原件目录 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r6/`。对照 task06、topic、manifest、AGENTS、A12、A07、t1hp/report01、t1hn/report03、t1gw/report04，按 dev-build、dev-debug、dev-tdd 核对可达调用与反例。未派发、切分支、合并或推送。未改 A13、TaskEditor、保活、S4、S8、全局授权及其他检出的产品文件。
- 客户端按 zh-modern-web-guidance 执行 `npx.cmd -y modern-web-guidance@latest search "confirm modal dialog" --skill-version 2026_12_03-43a3eefc` 及同前缀 `retrieve "dialog,platform-controls-dismiss-dialog,accessibility,html" --skill-version 2026_12_03-43a3eefc`。保留 guidance-search.txt、guidance-retrieve.txt 和完整 guidance.md。复用现有 Dialog、取消初始焦点和键盘关闭，未引入新平台 API。未改变用户输入的保存入口。

| 组 | 提交 | 父提交 | 树 |
| --- | --- | --- | --- |
| S1 | `580de533b845ed617d5fc6dfd81cefa8fffcabf8` | `f8ded41af28a91cd97f42f462066c60e561d04e4` | `2401578c28d3cd264b48628ba04f5c017b6ebdd6` |
| S5 | `a26caaf8a6b257b514b742a3bbd517b1f0281915` | `580de533b845ed617d5fc6dfd81cefa8fffcabf8` | `64818f90ec47edc3a0f56e1dcd9ef7a4023ce963` |
| S6 / S7 | `531d26c63b48ca8096bf6e5ee3c20b880aa52694` | `a26caaf8a6b257b514b742a3bbd517b1f0281915` | `d4af8e8dad7f4251e28bfec93431214d5383c555` |

### S1 原问题与最终发送

- 01 在开启监听复用的任务仓储和问题收件箱中，原任务已完成仍能新受理。已有唯一评论、等待执行槽时完成，以及刚落盘 sending 后完成，两个场景各误调一次模拟发送器。正常回答和丢回执仅核实两个对照通过。02 的本地原生夹具中，最终核实期间失去资格、缺服务仍取得输入意图并模拟提交，正常路径未调用准入。03 远端写路径在模拟提交后返回 unknown，预期为 stale。
- 新受理及 pending 重放核对 readCurrent。原回复键重读先核对主体与输入。同一发送者写成 sending 后，按原条目指纹、执行绑定、问题 ID 与版本、nativeRequestId、replyId、答案、会话可见性、停止与重试、任务当前状态再做同步判定。原条目已经确定失效时按原版本转 expired。恢复的 sending/unknown 只走 inspect。
- Tasks 提供内部 taskFinalAnswerAdmission。HomeCLI 本地核实通道及输入权后、认领意图前调用，远端在原主机状态核实后、提交前调用。缺服务拒发，核实读取不受发送准入阻止。原派遣、权限和外部工具面不变。
- 04–06 合成测试共 12 项通过，包括写入中断、原身份和错误问题输入、连续核实、通道等待失效及正常发送对照。没有向原生提供方、远端机器或真实会话发送。native-receipts.live.test.ts 只改不跑，增加无 sending 记录应拒绝，原双提交竞争仅在测试夹具内限定两个模拟输入。最终同步边界之后的外部变化及提供方是否接收仍需按原回答核实。

### S5 单项提前完成

- 07 在请求到达前重开前置、同名换 ID、改名、减少和清空等待项，目标版本不变，五次旧确认均意外成功。08 在弹窗打开后原数组变化，显示/提交依据随之改变。模拟丢回执也没有保留核实锁。
- tasks.setStatus 仍是原持久意图能力，默认不对外开放。输入复用 TaskEarlyCompletionDisclosure.shape.reasons，confirmEarlyCompletion 只接受可选的非空原文数组，旧布尔、空项拒绝。实际清单 plugins/tasks/huhu-plugin.json 仅列能力名，未改能力名和开放面。首次实读和写前授权后都按含 ID 的原始 waitingReasons 双向比较集合，不比较顺序，不代入 dependencyProblems。变动返回 early_completion_required 和当前原因。旧确认目标原字节不变、无成功事件，新确认只写一次完成评论。保留同状态幂等、普通完成和重开。
- CLI 的 --confirm-early-completion <json> 只转交显式输入，自动补读只取版本。手册同步说明重新披露、原版本与原意图查询。工作台列表、详情和首页共用状态 hook，在弹窗打开时固定任务和原因，取消或五秒内撤销不写。到期或离场带原始原因，提前完成预留 intentKey。明确拒绝后刷新，须重新发起确认。结果未知时保留锁，重试仅 readOperation，核对原能力、操作标识、目标 ID 与状态。未改编辑器、草稿保存、批量状态和普通完成写入参数。
- 11、12、13、14、15、16 分别覆盖状态 hook、服务、CLI 出站请求、描述符、首页及授权后变化。CLI 的 13 使用模拟 HTTP，14 直接核对真实描述符。09、10 的完整 Engine 夹具均在原 5000 ms 上限超时，未将超时认定为业务反例。

22、23 是在 S5 提交上复跑同两个入口，均再次触及原 5000 ms 上限，且 afterEach 清理模拟资料库报 EPERM。两次均未得到完整 Engine 的通过证据，按任务停止该项并交 Lead，不延长上限或再尝试。请重点复验 HTTP 原键重放及相同目标仅一条 close，CLI 从安装手册和真实会话执行原数组、旧布尔、无参数及原因变化。

### S6 后续冲突与清边证明

- 17 的十项失败中八项来自清边。混合移除恢复 A 的双副本时再复制 B，旧代码只写 C 的退休标记即产生提交证明。单项在回收前、零步、模板、发布中、定稿、消费已提交证明、以及证明后外改重新带回边时，也出现误回收、漏清或误报完成。事务提交前的图版本对照和无关冲突原本就能拦截或放行。
- 删除记录按每个移除项保存后续 ID 和路径，relatedIds 继续作冻结范围。系统回收前、清边计划（含零步）、事务提交、各步发布与定稿分别核对唯一性、诊断、原路径及当步版本。只有同批已确认移除并复查缺失的后续可排除。冲突时不选择副本。清边以文件原始 prerequisiteIds 为准。
- 核销 retained proof 前检查原移除范围、已提交步骤与当前实际依赖。先持久化本次步骤版本和未清范围，再释放证明，空 cleaningIds 标明已消费，避免崩溃后把旧证明套给补清操作。残边按最新可写原件重新 preparePatch，保留外改标题，已确认回收不再调用。混合例先只清 C、保留 A，核实 A 后两边清空，两模板按范围退休，回收共两次。单项例回收一次。

### S7 分类回滚后的原操作恢复

- 17 的另两项失败是分类树定稿冲突、已回滚而首次保存 uncertain 失败，以及分类提交已完成但业务回执丢失。两种情况下重建服务均把原记录投影为 partial。回滚本身失败的对照仍保护外部树字节。
- 删除结果和 TaskRecovery.frozen 复用同一条件。分类所有任务 removed 且 cleaned、无明确分类冲突、还没有 foldersRemoved 的窗口持续 needs_attention，锁住关联项。树提交保留证明，原操作补记成功后再释放。分类已不在且没有证明时保留核实状态。明确的分类冲突仍重走预览。
- 18、20 通过现有界面入口核对“继续恢复”到“继续原删除”，首次仅提交原 operationId 及本次调用意图。19 验证原树字节回滚、清边不还原、成功前无分类删除事件、有副本时拒绝核实、移走后明确核实才完成。已提交树只补记，回收一次，分类事务只执行一次。21 在本阶段完整服务文件 119 项通过。

24 继续前移冲突时点。若第一次取图时 B 已有同 ID 副本，两份文件都不在实体列表，第一版修复仍误调用回收一次。初始无关冲突对照通过。补充从 ID_CONFLICT 对应文件读取 frontmatter 的身份和前置声明，只按实际指向本次目标的边拦截，不选任何副本写入。25 在最终 S6/S7 差异完整运行 service.test.ts，121 项通过，包含“initial”和“initial-unrelated”。

## 实际执行记录

在上述检出下，PowerShell 的 `$prog` 指向 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program`，PATH 前置 `$prog/bin`，TEMP 和 TMP 同为 `D:/Document/code/huhu/temp/win-tmp`。每行独立执行，实际命令为以下前缀加表中完整参数。原始编号保留，07 早于 04，详见原件时间戳。日志头是进入队列时间，Vitest 的 Start at 才是开始执行时间。筛选未选中计在 skipped 中。未覆盖超时参数，未并行验证。

`node "$prog/with-verify-slot.mjs" -- pnpm --config.verify-deps-before-run=false exec vitest run`

| 原件 | 单文件与筛选 | Vitest | 退出码 |
| --- | --- | --- | --- |
| `01-S1-red.log` | `plugins/tasks/test/native-replies.test.ts` | 3 failed  /  2 passed (5) | 1 |
| `02-local-red.log` | `plugins/homecli/test/native-answer-admission.test.ts` | 3 failed  /  1 passed (4) | 1 |
| `03-remote-red.log` | `plugins/homecli/test/remote-task-dispatch.test.ts` | 1 failed (1) | 1 |
| `04-S1.log` | `plugins/tasks/test/native-replies.test.ts` | 7 passed (7) | 0 |
| `05-local.log` | `plugins/homecli/test/native-answer-admission.test.ts` | 4 passed (4) | 0 |
| `06-remote.log` | `plugins/homecli/test/remote-task-dispatch.test.ts` | 1 passed (1) | 0 |
| `07-S5-red.log` | `plugins/tasks/test/service.test.ts -t '收到单项请求前'` | 5 failed  /  101 skipped (106) | 1 |
| `08-UI-red.log` | `plugins/tasks/test/task-status-changes.test.tsx -t 'S5'` | 2 failed  /  17 skipped (19) | 1 |
| `09-cli.log` | `apps/cli/test/cli.test.ts -t '便捷命令'` | 1 failed  /  16 skipped (17) | 1 |
| `10-http.log` | `plugins/tasks/test/persistence-http.test.ts -t '依赖能力并发'` | 1 failed  /  69 skipped (70) | 1 |
| `11-UI.log` | `plugins/tasks/test/task-status-changes.test.tsx` | 19 passed (19) | 0 |
| `12-early.log` | `plugins/tasks/test/service.test.ts -t 'S5'` | 12 passed  /  94 skipped (106) | 0 |
| `13-cli.log` | `apps/cli/test/cli.test.ts -t 'S5'` | 1 passed  /  17 skipped (18) | 0 |
| `14-descriptor.log` | `plugins/tasks/test/persistence-http.test.ts -t 'S5'` | 1 passed  /  70 skipped (71) | 0 |
| `15-home.log` | `plugins/tasks/test/home-widget.test.tsx` | 3 passed (3) | 0 |
| `16-status.log` | `plugins/tasks/test/service.test.ts -t '提前完成'` | 1 passed  /  105 skipped (106) | 0 |
| `17-red.log` | `plugins/tasks/test/service.test.ts -t 'S[67]'` | 10 failed  /  8 passed  /  101 skipped (119) | 1 |
| `18-recovery.log` | `plugins/tasks/test/tasks-module.test.tsx -t 'S7'` | 1 passed  /  116 skipped (117) | 0 |
| `19-repair.log` | `plugins/tasks/test/service.test.ts -t 'S[67]'` | 18 passed  /  101 skipped (119) | 0 |
| `20-resume.log` | `plugins/tasks/test/tasks-module.test.tsx -t 'S7'` | 1 passed  /  116 skipped (117) | 0 |
| `21-service.log` | `plugins/tasks/test/service.test.ts` | 119 passed (119) | 0 |
| `22-cli-integration.log` | `apps/cli/test/cli.test.ts -t '便捷命令'` | 1 failed  /  17 skipped (18) | 1 |
| `23-http-integration.log` | `plugins/tasks/test/persistence-http.test.ts -t '依赖能力并发'` | 1 failed  /  70 skipped (71) | 1 |
| `24-initial-red.log` | `plugins/tasks/test/service.test.ts -t 'initial'` | 1 failed  /  1 passed  /  119 skipped (121) | 1 |
| `25-final.log` | `plugins/tasks/test/service.test.ts` | 121 passed (121) | 0 |

01–03 是 S1 反例，04–06 对应 S1 提交。07–08 是 S5 反例，09–10 是首轮集成尝试，11–16 在 S5 提交前格式化后运行。17–18 是 S6/S7 实施前，19–21 在第一版修复上运行。后续轮次见各组说明。各组依次核验，未在最终提交上统一重跑所有文件。没有仍在执行的本轮验证。

### 格式与文件

下列各行按原顺序通过相同共享槽，将上方命令的 `vitest run` 替换为 `oxfmt` 和 `oxfmt --check` 各执行一次，参数为各行列出的文件。S5 列入 10 个路径，工具实际检查 9 个代码文件，手册另以 diff 审核。

- `fmt-S1.log`　exit=0,exit=0　`packages/contracts/src/task-dispatch.ts plugins/homecli/src/engine/dispatch.ts plugins/homecli/src/engine/remote-task-dispatch.ts plugins/homecli/src/engine/sessions.ts plugins/homecli/src/engine/index.ts plugins/homecli/test/native-answer-admission.test.ts plugins/homecli/test/remote-task-dispatch.test.ts plugins/homecli/test/native-receipts.live.test.ts plugins/tasks/src/engine/index.ts plugins/tasks/src/engine/dispatch.ts plugins/tasks/src/engine/native-replies.ts plugins/tasks/test/native-replies.test.ts`
- `fmt-S5.log`　exit=0,exit=0　`plugins/tasks/src/engine/service.ts plugins/tasks/src/engine/index.ts plugins/tasks/src/ui/useTaskStatusChanges.ts apps/cli/src/main.ts apps/cli/test/cli.test.ts plugins/tasks/test/service.test.ts plugins/tasks/test/task-status-changes.test.tsx plugins/tasks/test/persistence-http.test.ts tests/e2e/workflows/tasks-layout.spec.ts skills/huhu-guide/references/cli.md`
- `fmt-S67.log`　exit=0,exit=0　`plugins/tasks/src/engine/task-recovery.ts plugins/tasks/src/engine/task-deletion.ts plugins/tasks/test/service.test.ts plugins/tasks/test/tasks-module.test.tsx`
- `fmt-S67-final.log`　exit=0,exit=0　`plugins/tasks/src/engine/task-recovery.ts plugins/tasks/src/engine/task-deletion.ts plugins/tasks/test/service.test.ts plugins/tasks/test/tasks-module.test.tsx`

## 资源与收尾

逐次排队前核对物理内存和 C、D 实际写入卷，定向单测日志头最低可用分别为 34.38、42.31、247.10 GiB，NTFS 无可用 inode 用量。运行期原件见 monitor-*.log，首段读取含中文的共享锁时有一次 PowerShell 编码解析提示，后续显式 UTF-8 读取，未影响共享锁和单测退出码。保留工作区既有依赖，指南临时副本已校验哈希后清理。

22、23 遗留的 huhu-c-9B0QVi 和 huhu-tasks-http-wRiDKn 位于本轮 TEMP。按报错原路径、创建时间、目录树无链接、写进程已退及目录内容核对后仅回收这两份夹具并确认路径不存在，见 fixture-cleanup.txt。 已复核 git worktree list --porcelain、hc ls --all 和 df -h、df -i。4 个既有检出含本工作树，保留给 Lead 集成，未新建检出或会话。hc 返回成功，清单含远端不可达提示，不据此认定远端状态。复核时 C、D 使用率分别为 83% 和 74%。未见与本工作树或两份临时库对应的测试、Electron 或浏览器残留进程。Git 无未暂存、暂存或未跟踪的产品改动。

## 未运行与 Lead 验收

- 本轮没有 E2E、截图、性能采样、构建、打包、全仓类型检查、lint 或全量套件。未验证真实系统回收站或断电崩溃。删除使用测试库、模拟移走文件和真实仓储事务，重开为新 TasksService，未接触用户文件。未实测跨进程并发或最终同步检查之后的文件替换。没有性能结论。
- 请 Lead 在整合版本同一共享槽复验上述定向文件和两个 Engine 入口，检查持久意图重放只返回原回执、旧确认零写，原生本地和远端通道只使用隔离合成数据。再核对副本存在、移走、原号继续恢复，持久化前中断、事务证明回收、只读后续及原件和外改字节。保留旧测试的明确分类冲突重新预览路径。
- Playwright 仅写入 `tests/e2e/workflows/tasks-layout.spec.ts` 的“S5 提前完成弹窗打开后前置重开，旧确认不写入，再确认只完成一次”。由 Lead 在独立桌面按文件及用例名执行，同时核对“完成前置立即进入接下来，重开前置恢复等待”“U05 详细新建带前置和提醒，提醒结果不明只核对原提醒”“U04 任务状态写入失败恢复原行，Agent 可手动完成”。确认详情、列表、首页、取消焦点、五秒撤销、离场和未保存文本均保留。整合类型检查与最终验收仍归 Lead。
