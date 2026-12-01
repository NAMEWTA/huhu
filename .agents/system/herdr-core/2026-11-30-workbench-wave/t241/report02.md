# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t241
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U03-knowledge.md
- 执行结果 — done

## 成果与运行指针

- 实现提交 — `ba00b91244f352a0746e088bf1948703bffee959`
- 实施记录提交 — `c5a1c43060b640be062ee9cc342e1c88be75405f`
- 知识库侧栏精简，Vault 从顶栏切换。富文本与阅读模式显示顶部属性，源码展示原始 YAML。普通属性和正文使用同一编辑缓冲，受管字段只读。标签来自 YAML。
- 笔记、文件夹、任务、收件项与档案接入系统回收站。桌面和获邀 Web 使用 Engine 所在桌面宿主，独立 Engine 新增锁定依赖 `trash@10.1.1`。系统拒收返回二次确认，提交时复核路径、修订、入口身份和权限。
- 系统还原经文件监听当作外部写入接纳。普通同路径笔记取得新身份，旧批注沿用原文档 ID。#18 M8/M9a/M11 接续接纳、授权与墓碑，并可使用 `readOnlyPropertyKeys` 提供受管字段。
- 复用来源、锁文件变更和具体证据见业务验收报告及 `docs/upstream/ledger.md`。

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

## 阻碍与接续

无。Lead 按上表验收 Linux，并在业务验收报告补记实际结果。

## Lead 验收

清单：t241 task02.md → done（派发层面）。业务验收待 Lead 在整合检出运行所列 E2E 后写入同名报告。后续：见 task03.md。
