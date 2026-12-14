# Task 02：nx02 — 多级分类树、folderId 与移除 project

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25v`（`codex-nx-core`）
- **派发单**：`task02.md`（承接已提交的 `task01.md` / `a8d27ead`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report02.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/02-folder-library.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/02-folder-library.md`

## 必读权威资料与上游复刻源码
1. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（重点 S2、S4 分类路径、S7 `tasks.folders.*` 与 `tasks.list`）
2. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md`（分类操作尺度与颜色/图标）
3. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/reuse.md` 与 `tasks/02-folder-library.md`
4. 上游 NextTodo 固定源码（`/home/wta/projects/huhu/temp/sources/nexttodo`，commit `6d9f9316`）：
   - `apps/web/src/api/types/Folder.ts`
   - `apps/web/src/views/folder-look.tsx`（14 预设色、自定义色与 40 图标定义）
   - `apps/web/src/views/drag.ts`（顺序键与拖动排序语义）

## 目标与要求
实现 **nx02：用一棵多级分类树收纳任务**，在 schema 3 中彻底删除 `project` 并引入独立多级分类树与 `folderId`：

1. **彻底移除 `project` 并完善 schema 3 任务字段**（`packages/contracts/src/kinds/task.ts`、`packages/contracts/src/dto/task.ts` 及全仓调用方）：
   - 删除 `project` 在任务 frontmatter、DTO、Writable/Patch、查询、搜索、表单、CLI、Agent Guide、示例与测试中的**全部旧业务用法**，不留兼容别名或隐式读取（遇到带旧字段或旧 schema 的文件按仓库未发布规则处理）。
   - 在任务 schema 3 中新增：
     - `folderId: string | null`（默认 `null`，表示根目录）
     - `order: number`（或稳定手工顺序键，同级按顺序键升序、再按 `id` 升序破同值）
   - 保留 `tags[]` 作为普通多值标签，继续服务跨分类搜索与自动化全匹配。
   - 任务 DTO 派生字段补充 `folderPath: string[]`（或 `folderPathLabel` / 分类路径投影，由当前分类树推导，不落盘到任务文件），以便行内「工作 / 网站改版」、面包屑与检索一致。

2. **多级分类树模型、持久化与并发防环**（`packages/contracts` + `plugins/tasks/src/engine/` + `plugins/tasks/src/shared/`）：
   - 建立独立、可版本化的分类树元数据存储（存于 Vault 受管目录，如 `.huhu/tasks/folders.json`，通过 Vault 原子写/版本校验/串行锁持久化，不搬移任何物理任务文件，只读 Vault 拒绝一切写入）。
   - 每个文件夹持有稳定 `id`、`parentId: string | null`（根目录为内建虚拟根 `null`，不可改名、移动或删除）、`name`、`order`（同级顺序）、`color: string | null`、`icon: string | null`、`createdAt`、`updatedAt`，以及树级/项级 `version`（供乐观并发与防环校验）。
   - 直接从 `temp/sources/nexttodo/apps/web/src/views/folder-look.tsx` 移植 14 种预设色、自定义色校验与 40 个图标常量到 `plugins/tasks/src/shared/folder-look.ts`（导出供后端校验和后续 UI 复用）。
   - 严格校验规则（S2）：
     - 名称去首尾空格，拒绝空名、包含 `/` 或 `\` 等路径分隔符的名称、以及同一 `parentId` 下重名（不同父级允许同名）；
     - 移动文件夹前串行化加锁校验：禁止移入自身或任意后代，禁止与目标父下重名；
     - **并发防环不变量**：同一 Vault 两个并发请求把 A 移入 B、把 B 移入 A，至多一项成功，任何时刻树中无环、无孤儿；
     - 支持建空夹（空夹在树中独立可见）、改名、改颜色/图标、同级排序（按锚点或目标顺序重排）、跨级移动文件夹、以及移动任务归属 `folderId` 与夹内手工顺序调整；
     - 改名或移动文件夹后，后代路径投影、子树未完成任务计数（`openCount` / `directOpenCount`）、筛选显示与搜索立即刷新；
     - 损坏分类引用（如任务指向不存在的 `folderId`）要明确暴露问题原因，不静默丢弃。

3. **能力注册与查询更新**（`plugins/tasks/src/engine/index.ts`、`service.ts`、`plugins/tasks/src/shared/search.ts`、`apps/cli/src/main.ts` 等）：
   - 注册 `tasks.folders.*` 读写能力（读写分别注册，显式声明作用域/风险/可见性，遵守只读与授权边界）：
     - `tasks.folders.list`：返回分类树节点、树版本、各节点子树未完成总数与本层计数；
     - `tasks.folders.create`：指定 `parentId`、`name`、可选 `color`/`icon`、`order`/锚点，支持幂等意图键；
     - `tasks.folders.update`：改名、改外观（`color`/`icon`）、调同级顺序，带版本校验；
     - `tasks.folders.move`：指定 `id`、`parentId`、同级锚点与版本校验；
     - （注：`tasks.folders.copy` 与 `tasks.folders.delete` 涉及跨边依赖与系统删除恢复，由 `nx06` 交付，但本票把分类存储与服务架构留出干净扩展点。）
   - 更新 `tasks.list` 查询参数：
     - 支持 `folderId?: string | null`（省略表示不限；显式 `null` 表示根目录）；
     - 支持 `includeDescendants?: boolean`（显式声明选父夹时是否含子孙，默认规则清楚明确：省略 `folderId` 不限，传入具体 `folderId` 时按 `includeDescendants` 筛选）；
     - 更新 `matchesQuery`（`plugins/tasks/src/shared/search.ts`）：用多级分类路径替换旧 `project`，继续按多词 AND 规则匹配标题、正文和分类路径。
   - 更新 `tasks.create` / `tasks.update`：接受 `folderId` 与 `order`，校验目标 `folderId` 存在（非 `null` 时），拒绝旧 `project` 字段；移动任务分类时保留任务 ID、评论、计划、派发历史，且**不递增 `inputRevision`**（S7：合法移动分类不生成新的执行输入！）。
   - 同步更新全仓其余 `project` 消费方（如 `TaskEditor.tsx` / `TasksModule.tsx` / `TaskViews.tsx` 最小可用适配、Inbox 转换、Automations 模板任务、CLI、Agent Guide、测试夹具等），确保全仓无旧 `project` 残留。

4. **测试与 E2E spec**：
   - 更新并扩充定向单测（覆盖 `plugins/tasks/test/shared.test.ts`、`plugins/tasks/test/service.test.ts`、`plugins/tasks/test/persistence-http.test.ts` 等）：
     - 不同父级同名夹、改名与跨级移动后路径投影与子树计数更新；
     - 同父重名、空名、路径分隔符、移入自身/后代、只读写入全部拒绝；
     - 并发 A→B 与 B→A 移动至多一笔成功，树无环无孤儿；
     - 旧 `project` 输入被 strict schema 拒绝；
     - 任务移动不改物理文件路径、不递增 `inputRevision`；
     - 14 预设色、自定义色、40 图标校验与同级手动排序；
     - 分类路径检索与普通 `tags[]` 跨夹全匹配；
   - 在 `tests/e2e/workflows/tasks-layout.spec.ts` 中编写/更新场景「多级分类与任务移动」（**只写不跑 E2E**）。

## 硬性约束
- 仅写业务代码、单测和上述 E2E spec，不修改 `.agents/dev/changes/` 下的验收报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-tasks` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report02.md`，包含：
1. 任务身份核对（共享根、`t25v`、`task02.md`、工作目录、分支与最终 commit SHA）
2. 执行状态
3. 新增/修改的 schema 3 字段、`tasks.folders.*` 能力契约、`folder-look.ts` 导出及全仓 `project` 清理摘要
4. 已运行的定向单测清单与单包 typecheck 结果
5. 未运行的验证项清单（含 E2E spec 与用例名）
6. 供 `nx03` 与 `nx04–06` 复用的关键契约与服务入口说明
