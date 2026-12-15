# 现状与复用依据

2026-12-15 在主检出 `4a98db0ee292e82d87f1b5a9ec6388fa8c6b990a` 对照源码。下表路径从仓库根起算。[需求简报](brief.md)中的截图与源码分别取证，未运行应用。现有实现已覆盖所需基础能力，计划沿用 Huhu 内部实现。本机未见 `temp/sources`，本次不提议新框架或复制外部项目。

## 目录如何进入文件树

| 当前入口 | 观察及实施时需核对的消费者 |
| --- | --- |
| `plugins/notes/src/ui/explorer/filesDeps.ts` 的 createFilesDeps、`ResourceTree.tsx` | 分页请求 vault.list 时显式包含受保护项，映射后通知 onListed。用户配置的隐藏项和“显示已隐藏项目”另有状态。计数和节点要用同一批可见条目。 |
| `packages/vault/src/list.ts`、`paths.ts`、`watch/snapshot.ts`、`watch/watcher.ts`、`index/vault-index.ts` | 受保护名包含 .huhu、.agents、.git、node_modules。通用快照和监听跳过 .huhu。仅改根目录字符串会影响索引、外部刷新和附件解析。不要全局开放内部目录。 |
| `packages/contracts/src/kinds/index.ts` 的 KINDS、`packages/vault/src/semantic/repository.ts` | task、task-run、capture、comment、memory、wiki 共用语义仓库。检查目录推导、文件事件、导入导出与删除。工作台 `packages/workbench/src/engine-client/query.ts` 还按 Tasks/ 前缀失效缓存。 |
| `plugins/notes/src/engine/archives/service.ts`、`vault-path.ts`、`plugins/notes/src/ui/archives/route.ts` | 档案按目录层级识别，当前路径守卫拒绝受保护段。检查同模块 service、tabs、NotesModule，及 `packages/contracts/src/archives.ts`、`plugins/inbox/src/engine/service.ts`、`packages/kernel/src/capabilities/vault.ts`。示例库 [双链示例](../../../../../../../apps/desktop/resources/demo-vault/双链示例.md) 写死了目录。 |
| `plugins/notes/src/engine/knowledge/catalog.ts`、`documents.ts`、`forget.ts`、`packages/kernel/src/knowledge-access.ts` | 证据、Wiki、技能草稿有独立的根目录预览、登记和读取策略。默认根在多处使用，Wiki 和记忆共享根。需要区分受管写入与用户提供的原文路径，保留遗忘和授权约束。 |
| `plugins/versioning/src/engine/sync.ts`、`index.ts`、`plugins/tasks/src/engine/task-sync-validation.ts`、`packages/vault/src/package/package.ts`、`packages/kernel/src/capabilities/package.ts` | Git 对 .huhu 有具体纳入清单，对知识产物有排除项。资料库包采用不同的过滤规则。当前 .huhu/notes/ 可被同步，不能默认其下所有文件都可分享。 |
| `plugins/ledger/src/engine/store.ts`、`plugins/automations/src/engine/plan-database.ts`、`packages/vault/src/bundled-skills.ts` | 存在已归位的数据，如 .huhu/ledger 和 .huhu/automations。另有要求固定发现位置的 .agents/skills。保留其功能，避免在 .huhu 下再造一份。 |

## 表单、插件与自动化

- **S2**　`packages/editor/src/rich/RichMarkdownEditor.tsx` 调用 PropertyPanel。内置的 `packages/editor/src/vendor/open-knowledge/app/src/components/PropertyWidgets.tsx` 已有 rows=1、resize-none 和 field-sizing-content。共享 `packages/ui/src/styles/components/core.css` 为 textarea 设最小 88px、纵向可拖动。实施先看实际命中样式与布局，避免误改全局表单。参照[编辑器](../../../../notes/context/knowledge-editor.md)和[样式规范](../../../../notes/context/design-system.md)。
- **S3**　`packages/kernel/src/mcp-sources/index.ts` 的清单已有 vault-open，但 defaultEnabled 为 false。`apps/engine/src/boot.ts` 单独装配 LocalMcpListener，`packages/kernel/src/capabilities/system.ts` 处理插件切换与服务停用。沿用现有用户覆盖及重置逻辑。见[能力网关](../../../../notes/context/mcp-gateway.md)。
- **S4**　`plugins/automations/src/ui/PlanDirectory.tsx` 用 MasterDetailPane，名称按钮调用 selectPlan，另有批选、beforeLeave 和 PlanRowActions。核对筛选、编辑、菜单跳转、来源回跳。
- **S5**　同目录 OccurrenceHistory.tsx 由“查看”设置 selected，在 Dialog 中挂载 OccurrenceDetail。AutomationsModule.tsx 也用该组件显示运行结果，并另有通知详情。区分入口，避免无意改动其他页面。复用 `packages/ui/src/components/DataTable.tsx` 的 onSelect、操作和选择单元格事件隔离，以及同目录 SlideDrawer 的右侧面板与焦点处理。见[任务与自动化](../../../../notes/context/tasks-and-automations.md)。
- **S6**　`plugins/ssh/src/ui/HostEditorDialog.tsx` 的保存密码路径进 `plugins/ssh/src/engine/host-configurations.ts`。HostConfigurations 依赖注入的宿主，缺失时可报 local-protection-unavailable。`packages/kernel/src/credentials/module-credentials.ts` 将可携带定义与本机凭据版本分开，`apps/engine/src/module-credential-host.ts` 有系统钥匙串依赖。截图不足以定位具体系统错误。检查 boot 装配、key-library、host-intents、导出选择及 `tests/e2e/visual-audit.spec.ts` 的旧预期。参照[SSH](../../../../notes/context/ssh.md)与[模块凭据](../../../../notes/context/workbench.md)。

## SSH 随库携带的复用边界

当前 ModuleCredentials 的 definitionFile 指向 `.huhu/module-credentials/<标识摘要>.json`。它与同步配置中的 `.huhu/ssh/hosts/` 是两个位置。规格 S6 给出主机定义新址，需同步切换 hostPackageFile、sshPortablePackageFiles、`apps/engine/src/boot.ts` 中的 portableDefinitions、导入校验和同步选择，禁止保留第二个定义源。其他模块继续使用原有宿主。

沿用 `plugins/safe/src/engine/crypto.ts` 的口令派生及加解密和 `store.ts` 的密钥封装、分版本写入思路。共享代码放入已有公共层，避免插件互相依赖。沿用 ModuleCredentials 的修订、用途与目标绑定约束。Vault 包的 localState 同时参与文件收集、计算条目和恢复，Git 的 classify 另有判断，需覆盖两端。密文在写入可携带位置之前即完成加密。

## 前端核对

已执行 Modern Web Guidance 的 autosize textarea、open modal drawer、interactive table rows 搜索和表单自适应、抽屉、对话框、无障碍、表单及 HTML 指南读取。属性高度要检查最小尺寸、布局拉伸和不支持原生自适应时的回退。保留可聚焦的真实控件和表格语义。桌面依根 package.json 的 Electron 44.9.1 在实施时核实随附 Chromium，Web 按 Baseline Widely available 核对。
