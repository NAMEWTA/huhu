# nx02　多级分类树与任务归属

| 任务身份 | 核对结果 |
| --- | --- |
| 执行状态 | `done` |
| 共享根 | `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program` |
| 派发地址 | `t25v`（`codex-nx-core`） |
| 派发单 | `t25v/task02.md` |
| 回执 | `t25v/report02.md` |
| 工作目录 | `/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks` |
| 分支 | `feat/wave-tasks` |
| 前置提交 | `a8d27eaddb7dfff28c4de917f8cd824748ff913f` |
| 最终提交 | `fa856d6018f81eab2e8bb3a25cb6b06882660556` |
| 工作树 | 干净 |

## 数据与行为

- schema 3 frontmatter 新增 `folderId: string | null` 和非负整数 `order`。省略归属使用虚拟根 `null`。省略文件顺序的 schema 3 任务读为 `0`。新建任务和改归属时，未显式指定顺序则使用写入时的 Unix 毫秒。文件夹内任务按 `order`、`id` 排序。跨分类的全局视图沿用原有状态、到期日和标题顺序。
- 任务 DTO 实时投影 `folderPath: string[]` 和 `folderProblem: string | null`。悬空归属保留在全局列表，行和详情显示原因，派发校验也会提示。检索对标题、正文和各级分类名做多词 AND 匹配，`tags[]` 继续为普通标签并支持跨分类全匹配。
- 分类元数据以独立 schema 1 存放在 Vault 内的 `.huhu/tasks/folders.json`。每个节点存储稳定 ID、父 ID、名称、顺序、外观、创建及更新时间和项版本。虚拟根只用于定位和聚合。分类写入在串行队列内校验树及项版本，通过 Vault 条件原子写提交。名称会裁剪空白，不接受空名、路径分隔符和同父重名。并发互移只允许一笔成功。Git 同步白名单包含该元数据文件。
- 分类改名或移位后，任务路径与计数重新从当前树和任务状态推导。任务移动只更新归属、顺序和编辑版本，保留物理文件路径、任务 ID、评论、计划及派发历史，`inputRevision` 和 `inputHash` 保持稳定。
- 任务 frontmatter、DTO、写入与查询 schema、搜索、工作台、CLI、Agent Guide、自动化调用点和测试夹具已经切换。代码里任务 `project` 只用于拒绝旧输入、旧任务文件或旧版本恢复，以及相应的测试。带旧字段的文件和旧 schema 进入 Vault 文件问题路径，保留原有字节。既有 Inbox 转换与自动化模板的未指定归属任务落入根目录。
- 工作台现有入口提供空夹创建、分类外观编辑、跨级及同级排序、根目录及分类筛选、任务归属编辑、行内和详情的路径入口。分类筛选会纳入具体分类的子孙。新增的 E2E 场景集中在指定 spec，其他 E2E 只同步了现有的旧字段调用、夹具或定位器。

## 能力契约

| 能力 | 输入与输出 |
| --- | --- |
| `tasks.folders.list` | 输入空对象，返回 `{ treeVersion, root, folders }`。节点按父级先于子级返回，带 `path`、`openCount` 和 `directOpenCount`。前者汇总自身及后代未完成任务，后者只数本层。 |
| `tasks.folders.create` | 指定 `parentId`、`name`，可选 `color`、`icon`、`placement`、`expectedTreeVersion`。 |
| `tasks.folders.update` | 指定 `id`、`expectedVersion` 和 `patch`。可修改名称、外观或同级位置，可选 `expectedTreeVersion`。 |
| `tasks.folders.move` | 指定 `id`、`expectedVersion` 和目标 `parentId`，可选 `placement`、`expectedTreeVersion`。同父时可用它重排。 |
| `tasks.list` | 省略 `folderId` 表示全范围，显式 `null` 表示根本层，具体 ID 默认只查本层。`includeDescendants: true` 扩展到所选根或分类的子树。 |
| `tasks.create`、`tasks.update` | 接受 `folderId`、`order`，校验非根分类存在。只提交顺序时保留任务原有归属。 |

四个分类能力均为普通风险。分类读取为 read，允许授权后对外暴露，默认关闭。三个分类写入为 write，限工作台调用，Vault 只读时拒绝。三个写入均接受 Gateway 的持久 `intentKey`，等价输入重放已记录的结果。写入返回 `{ folder, treeVersion }`。位置可传 `{ order }` 或同级 `{ beforeId }`，`beforeId: null` 表示末尾。创建或移动省略位置时追加。锚点间的整数间隔用尽时，服务在同一写入内重排该组并刷新受影响的项版本。

`plugins/tasks/src/shared/folder-look.ts` 导出 `FOLDER_COLORS`（14 色）、`FOLDER_ICONS`（40 项）、`parseFolderHex`、`normalizeFolderColor`、`folderColorHex`、`isFolderIcon`。六位自定义色允许省略 `#`，保存为小写 `#rrggbb`。整理顺序沿用按同级锚点定位的语义。[Folder 类型](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/api/types/Folder.ts) · [外观定义](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/views/folder-look.tsx) · [颜色解析](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/domain/folder-color.ts) · [拖动顺序](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/views/drag.ts)

## 已运行验证

15 个定向单测文件全部通过，共 312 个用例。每个文件分别执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。最终重跑的 HTTP 用例通过实际能力入口检验创建意图跨重启重放、编辑和移动意图重放、版本冲突、权限、只读与旧字段校验。[原始日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx02)

| 测试文件 | 通过 |
| --- | ---: |
| `plugins/tasks/test/service.test.ts` | 22 |
| `plugins/tasks/test/shared.test.ts` | 11 |
| `plugins/tasks/test/persistence-http.test.ts` | 57 |
| `plugins/tasks/test/ui-shared.test.ts` | 9 |
| `plugins/tasks/test/task-completion.test.tsx` | 2 |
| `plugins/tasks/test/task-status-changes.test.tsx` | 5 |
| `plugins/tasks/test/tasks-module-time-zone.test.tsx` | 3 |
| `plugins/tasks/test/dispatch-panel.test.tsx` | 3 |
| `plugins/automations/test/service.test.ts` | 49 |
| `plugins/automations/test/task-scan-occurrences.test.ts` | 43 |
| `apps/cli/test/cli.test.ts` | 17 |
| `packages/vault/test/repository.test.ts` | 21 |
| `packages/workbench/test/engine-client.test.ts` | 40 |
| `plugins/versioning/test/history.test.ts` | 13 |
| `plugins/versioning/test/sync.test.ts` | 17 |

每个包分别执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包名> typecheck`。

| 单包类型检查 | 结果 |
| --- | --- |
| `@huhu/contracts` | 退出 0 |
| `@huhu/plugin-tasks` | 退出 0 |
| `@huhu/plugin-automations` | 退出 0 |
| `@huhu/cli` | 退出 0 |
| `@huhu/workbench` | 退出 0 |
| `@huhu/plugin-versioning` | 退出 0 |

初次类型检查发现分类表单缺少 `open` 属性，以及十六进制正则捕获组可能缺失，已修正并重跑。当前工作树缺少 Cordis 和 Cosmokit 的 vendor 类型产物，核对源文件与主检出一致后临时链接主检出的已有产物，验证后已回收临时链接。提交前 `git diff --cached --check` 通过。

## 未运行的验证

- Lead 的 Playwright 入口为 `tests/e2e/workflows/tasks-layout.spec.ts`，用例「多级分类与任务移动」。场景覆盖创建多层和空夹、从编辑器移动任务、改分类名称和外观、跨级移动后刷新列表及计数，以及移动前后的任务文件路径和输入版本。
- 真实 Electron 与 Web 走查、其他 E2E、真实远端 Git 同步、全量单测、全仓类型检查、lint、knip、构建、打包和视觉截图由整体验收安排。

## 后续票复用入口

- `nx03` 可继续通过 `TasksService.read/list` 或引擎内 `taskQuery` 读取原任务 ID、分类路径及原派发输入身份。任务关系可继续以稳定任务 ID 关联。
- `nx04–05` 可直接使用 `TasksService.folderTree()`、`TaskFolderSnapshot`、`tasks.folders.list` 与 `tasks.list` 的分类范围，复用父级优先顺序、路径、两级计数和外观常量。分类变化通过 `entity.changed` 的 `task-folder` 事件刷新任务查询。具体左树、文件夹页及拖放动效在后续视图票接入。
- `nx06` 的复制及删除可从 `TasksService.folders` 和 `TaskFolderSnapshot` 开始。复合写入沿用分类锁外层、任务锁内层的顺序。快照提供按 ID 访问、路径、祖先及子树范围，创建、排序、移动共用 Vault 条件写和版本检查。

### Modern Web Guidance

- `forms` 指南要求用 `for` 和 `id` 关联标签与控件。分类编辑器及任务归属选择器沿用项目的 `Field` 与原生 `Select` 实现该关联。


---
## Lead 阶段核验（2026-12-02 14:04）
- 清单决定：`task02.md` 阶段实施验收通过（`fa856d60`，15 个单测文件 312 通过、6 个单包 typecheck 退出 0），待阶段一整合候选实机跑通 E2E 与截图验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/02-folder-library.md`。
- 后续安排：继续在同一终端 `t25v` 派发 `task03.md`（`nx03` 前置依赖、DAG 防环、可做清单与有效截止计算）。
