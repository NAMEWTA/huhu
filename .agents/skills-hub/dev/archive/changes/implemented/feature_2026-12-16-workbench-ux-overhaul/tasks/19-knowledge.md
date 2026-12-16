# 19 知识库、历史与冲突保留可操作内容

**已确认，待实施。** 知识检索、作业和版本冲突的状态可追溯，作者写的正文折叠保持原意。

- 对照[规格 V](../spec.md#v)及[决定 D09、D13](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[01](01-surface.md) 交付的统一披露、日期与标题规则。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S16 字阶与变更](../prototype/index.html#S16)。S16 仅供字阶与密度对照，本模块未单独模拟，按审计逐项回到真实模块验收。
- 见[设计 `01、05`](../design.md)与[terminal.js](../prototype/js/terminal.js)、[shell.css](../prototype/css/shell.css) 的 rightPanel。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/notes/src/ui/{KnowledgeJobs,KnowledgeSearch,KnowledgeWiki}.tsx、viewers，plugins/versioning/src/ui/{VersioningModule,conflicts/ConflictView}.tsx，packages/editor 下 Accordion 与 Callout。 [审计](../audit.md)记录了当前差距和调用方。

核对知识库与版本全域时间。依审计区分业务披露和正文节点，保留冲突双方、来源、历史与用户文档的往返行为。

按审计表的分类负责 `Accordion.tsx:26`、`Callout.tsx:118`、`KnowledgeJobs.tsx:158`、`KnowledgeSearch.tsx:498`、`KnowledgeWiki.tsx:246`、`ConflictView.tsx:325`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/knowledge-memory.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 作业失败、检索来源、Wiki 切换与冲突对照可用键盘复核。切库和切时区不露旧值，冲突仍需明确选择。
- [ ] 带正文折叠的样例导入、编辑、导出仍保留层级和正文。无权限时不暴露私密内容，不因关闭披露隐式解决冲突。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/notes/test/knowledge-search.test.ts
pnpm exec vitest run plugins/versioning/test/conflicts.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/p7-knowledge.spec.ts -g '知识作业与文档折叠互不影响'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
