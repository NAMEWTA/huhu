# U03 知识库：侧栏、系统回收站、顶部属性与 YAML 标签验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U03-knowledge.md)

## 实施记录

**实施完成，待 Lead 验收。** 候选提交 `ba00b91244f352a0746e088bf1948703bffee959`。环境为 Linux，Node 24.22.1。验证串行持有共享锁，执行前检查物理内存、cgroup 和磁盘余量。

### 行为与接口

- K1：知识库侧栏从“文件资源管理器”开始，Vault 切换由工作台顶栏提供。
- K2：文件树、笔记菜单、任务、收件箱与档案共用系统删除。桌面与获邀 Web 通过运行 Engine 的桌面宿主调用 Electron `shell.trashItem`，独立 Engine 使用锁定的 `trash@10.1.1`。拒收后第二次确认绑定规范化路径、文件或目录树的修订、发起入口身份和当前权限。只有确认成功并实际移除后才回报 `trash` 或 `deleted`。清除了 Huhu 回收站、旧恢复和永久删除能力、项目数据包排除项、客户端入口及正文标签旧能力。静态搜索未发现旧回收站路径或旧能力调用。
- K3：富文本和阅读模式在正文顶部复用 Open Knowledge 属性面板，源码模式显示 YAML。普通属性、正文和撤销共用一个 `Y.Text`。检查器中的属性页已移除。当前候选以已保存的 `huhu.kind` 识别受管文档，`huhu` 和 `memory` 字段在面板只读，Engine 拒绝通过笔记保存改写它们。受管模块可经 `readOnlyPropertyKeys` 传入其判定结果。
- K4：Vault 只索引 YAML `tags` 的字符串和数组内的字符串。正文井号经解析和序列化均保留为普通文本。“全部标签”只列有标签的文件，支持按标签筛选并显示各文件的标签，空态提示添加 `tags`。两个示例笔记已改用 YAML。
- #18 接口：普通笔记从系统回收站还原后，由 Vault 文件监听当作外部新增接纳。同路径还原文件分配新身份，原批注仍按原文档 ID 保存。#18 M8/M9a/M11 接续接纳、授权和墓碑链路，使用现有观察入口和顶部面板。
- 来源与落点见台账。根锁文件新增 `trash@10.1.1` 及其传递依赖。 [复用台账](../../../../../../../../docs/upstream/ledger.md#u03-知识库属性标签与系统回收站)

### 已运行

- 以下各行均使用共享锁和 Node 24.22.1。普通单测命令为 `pnpm exec vitest run <文件>`。编辑器上游用例以 `pnpm --dir packages/editor exec vitest run --config vitest.vendor.config.ts <相对编辑器包的文件>` 逐文件运行。
- 包级类型检查命令为 `pnpm --filter @huhu/<包> run typecheck`。`contracts`、`vault`、`kernel`、`ui`、`editor`、`workbench`、`plugin-notes`、`plugin-tasks`、`plugin-inbox`、`plugin-ledger`、`engine`、`desktop` 均通过。
- `git diff --check` 通过。14 个改动的 E2E spec 与辅助文件通过 TypeScript 语法解析。
- 原始输出、检查脚本和完整日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U03-knowledge/`。

22 个定向单测文件共 380 个用例通过。

| 定向单测文件 | 通过 |
| --- | ---: |
| `packages/vault/test/system-deletion.test.ts` | 3 |
| `plugins/notes/test/service.test.ts` | 48 |
| `plugins/tasks/test/service.test.ts` | 14 |
| `plugins/inbox/test/service.test.ts` | 13 |
| `plugins/notes/test/archives.test.ts` | 20 |
| `plugins/ledger/test/references-engine.test.ts` | 2 |
| `packages/editor/test/host-files.test.ts` | 19 |
| `apps/desktop/test/engine-supervisor.test.ts` | 7 |
| `plugins/notes/test/domain-exposure.engine.test.ts` | 13 |
| `plugins/notes/test/comments.test.ts` | 29 |
| `packages/editor/test/file-tree-feedback.test.ts` | 7 |
| `packages/vault/test/search.test.ts` | 7 |
| `plugins/notes/test/explorer-deps.test.ts` | 11 |
| `packages/editor/test/core-routes.test.ts` | 9 |
| `packages/editor/test/host-feedback.test.tsx` | 27 |
| `packages/editor/test/file-tree-feedback.test.tsx` | 7 |
| `packages/editor/src/vendor/open-knowledge/core/src/extensions/marked-inline-leaf-schema.test.ts` | 24 |
| `packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.dom.test.tsx` | 28 |
| `packages/editor/test/markdown-parity.test.ts` | 35 |
| `packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/suggestion-atomicity.dom.test.tsx` | 2 |
| `packages/vault/test/operations.test.ts` | 46 |
| `plugins/notes/test/attach.test.ts` | 9 |

### 待 Lead 运行的 Linux E2E

| Spec | 用例 |
| --- | --- |
| `tests/e2e/knowledge/system-deletion.spec.ts` | U03 Linux 笔记和文件夹进入系统回收站，系统外部还原后重新出现在文件树 |
| `tests/e2e/workflows/vault-commit.spec.ts` | F04 获邀 Web 在系统拒收后可取消，按同一修订确认才永久删除 |
| `tests/e2e/knowledge/editor-s3-properties.spec.ts` | S3：属性显示、只改属性不丢正文与其它键、改正文保留 frontmatter、未保存正文时改属性落同一文件<br>S3：坏 YAML 不被清空——面板给出诊断，源码里的原文保留<br>C01–C03：BOM / CRLF / BOM + CRLF 属性同步、只读及磁盘字节保真<br>U03 标签仅来自 YAML，受管属性在富文本中只读 |
| `tests/e2e/workflows/acceptance.spec.ts` | U03 知识库侧栏从文件资源管理器开始，顶栏仍可切换 Vault<br>AR-16 随包 demo vault：通讯录、双链、被链接和 YAML 标签可用 |
| `tests/e2e/knowledge/editor-parity-closeout.spec.ts` | 井号保持为正文，维基链接候选来自当前 Vault 并可保存重开<br>Backspace 按字符编辑行尾井号正文，维基链接仍可整体删除 |
| `tests/e2e/knowledge/explorer-keyboard.spec.ts` | A07：非 Markdown 副本送入系统回收站，外部还原保留字节 |
| `tests/e2e/knowledge/attachments.spec.ts` | 笔记改名后附件引用仍有效；附件被删除后笔记原文不变且不崩溃 |
| `tests/e2e/knowledge/comments-persistence.spec.ts` | D01 / D06 属性评论取消不落盘，创建后重开与移动均保留 |
| `tests/e2e/workflows/archives-tabs.spec.ts` | E01 分区顺序为 文件/星标/日记/标签/档案；点“档案”打开唯一的档案首页标签，再点只聚焦；类型页 / 记录页同样是标签<br>E01/E04 档案标签随 Vault 记录：重载后恢复；档案删除后记录标签消失 |
| `tests/e2e/workflows/ledger.spec.ts` | L10 财务笔记可关联、打开和修复，Notes 停用时仍可记账和预览复盘 |
| `tests/e2e/workflows/workbench-knowledge.spec.ts` | UX03：右栏收起时正文铺满，锚定批注可提交、编辑、定位和删除 |
| `tests/e2e/shell.spec.ts` | 知识库：文件夹重命名、移动、删除（整体进回收站）<br>知识库：关闭自动保存后，未保存的编辑在“重命名”和“移到回收站”之前先落盘，不丢内容<br>任务界面：分类计数、搜索、新建对话框（截止日 / 项目 / Agent 执行）、列表 / 看板 / 月历、详情面板、编辑与删除 |
| `packages/editor/test/e2e/tree.spec.ts` | A07：复制与删除交给宿主 |

### 未验证

- Linux 桌面真实回收站与系统还原、获邀 Web 实际交互、三模式与撤销交互、示例 Vault 界面均留给 Lead 运行上列 E2E。桌面监督器、CLI/MCP 撤权及旧修订确认已有定向验证，回收站使用夹具。
- Windows、macOS、真实 SSH 主机与密钥、真实远程 HC machine、release 打包均未验证（用户自测）。

### Lead 首轮 Linux E2E 回归修复

Lead 在 `main@261f75b9` 捕获这些失败。修复提交 `44750f7197da67c6518912b5b6acbd5fbe36bd0a`。原日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/`。

| 回归入口 | 定位与修复 |
| --- | --- |
| `acceptance.spec.ts` 的 U03 顶栏 Vault（`e2e-2-2.log`） | 测试点击“打开其他 Vault…”后直接寻找确认框。该确认框在系统目录选择返回有效路径后打开。测试为系统选择器提供临时 Vault 路径，核对标题、取消和原侧栏。 |
| `acceptance.spec.ts` 的 AR-16 示例 Vault（同上） | 文件名按钮与 YAML 徽标是同一行的并列元素。测试现在检查整行的徽标，并保留标签筛选、通讯录、双链和被链接检查。 |
| `editor-s3-properties.spec.ts` 的 S3 顶部属性（`e2e-2-5.log`） | 产品缺陷。属性表单写入共享 `Y.Text` 时带 `FORM_WRITE_ORIGIN`，共享撤销管理器漏收这个事务来源。让绑定和撤销管理器共用同一来源对象。原 E2E 继续核对磁盘上的撤销与重做。 |
| `explorer-keyboard.spec.ts` 的 A07 非 Markdown 副本（`e2e-2-7.log`）与 `shell.spec.ts` 的关闭自动保存后移动到回收站（`e2e-2-12.log`） | 两处都用在运行时才调用裸 `require` 的回收站桩。改为在 Electron 主进程安装桩时从 `process.getBuiltinModule` 取文件模块，再沿生产 IPC 到达该桩。两项保留回收成功、原件字节、外部还原或未保存编辑落盘的断言。 |

`pnpm exec vitest run packages/editor/test/document-history.test.ts` 先复现 YAML 已变更但撤销不可用，修复后 2 项通过。使用上游配置逐文件运行 `src/vendor/open-knowledge/app/src/editor/source-undo-mode-flip.test.ts`，16 项通过。`pnpm --filter @huhu/editor run typecheck` 通过。所有命令持共享锁并使用 Node 24.22.1，日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/`。

修改过的 4 个 Playwright spec 与辅助文件通过语法解析。以上 5 个 E2E 等待 Lead 重跑。Lead 同一基线的真实 Linux 回收与外部还原（`e2e-2-3.log`）和获邀 Web 二次确认（`e2e-2-4.log`）均已通过。

### 第三批 Linux E2E 回归修复

- 状态 — 实施完成，待 Lead 验收。
- 提交 — `d798d548f09dd07f49de233f35c2ce085827f152`（`fix(vault): report immediate system trash restoration (U03)`）。
- `SystemDeletion` 确认成功后，`ReceiptLog` 清除该路径及子项较早的写入回执，并通知 `VaultWatcher` 重新检查。路径在批处理前以原 inode 和原字节返回时，监听器会发出创建事件。分批观察到删除与还原时，同一路径也不会被配对成自身改名。夹具用 rename 模拟系统回收站并在原生监听和轮询两种模式核对事件及字节。
- Lead 基线为 `main@ae25366e`（Linux、xvfb）。[原始日志与 trace](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead)

以下命令在同一个共享锁的保护下串行执行，每次只运行一个测试文件或一个包的类型检查。

- `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/watcher.test.ts` · 12 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-vault-watcher.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/system-deletion.test.ts` · 3 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-vault-system-deletion.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/vault run typecheck` · 退出码 0。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-vault.log)

Lead 复跑以下用例。

- `tests/e2e/knowledge/explorer-keyboard.spec.ts` · A07：非 Markdown 副本送入系统回收站，外部还原保留字节。

Windows/macOS 和发布包未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`packages/vault/test/system-deletion.test.ts`、`watcher.test.ts`、`vault-index.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/knowledge/system-deletion.spec.ts`（`c2-e2e-knowledge-4.log`）、`tests/e2e/knowledge/editor-s3-properties.spec.ts`、`tests/e2e/knowledge/explorer-keyboard.spec.ts`（`c2-e2e-knowledge-2.log`）、`tests/e2e/knowledge/knowledge-combined.spec.ts`（`c12-e2e-combined.log`）与 `c12-e2e-u09-1.log`（18/18）通过。Windows/macOS 系统回收站为未验证（用户自测）。
