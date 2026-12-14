# t2n5 独立返工回执

**交付状态：已独立提交，待 Lead 集中复验。**

| 项目 | 内容 |
|---|---|
| 身份 | Herdr Core `t2n5`，Codex 独立实施者 |
| 派发模型 | GPT 6.3 Astra，xhigh |
| 任务 | P1-01、P2-02、P1-02 档案箭头部分 |
| 原候选 | `758a21e44f124156a35f8b345d07e142fe7f44f2` |
| 分支 | `batch/recheck-notes-rows` |
| 独立提交 | `5875d697413f0dde6de512f2af59ba4602953a2a` |
| 改动规模 | 19 个文件，新增 401 行，删除 499 行 |

## 一、实施覆盖

- **P1-01**　Notes 搜索、标签、大纲、档案及相关普通列表，Versioning 文件、修订、提交历史和冲突文件行，统一使用共享控件的具名变体。保留树深、业务列宽、独立操作、选中语义和回焦逻辑。
- **作者门禁**　扩展 JSX 与 CSS 关联分析，识别共享按钮内部及外层容器的交互状态重绘。支持导入别名、命名空间、动态类名、嵌套选择器及 `:has()`。规则未硬编码业务类名。
- **P2-02**　删除 `.notes-text-button` 及其悬停、危险状态样式，清理已替换的树行、历史行和其他旧按钮样式，同步收回失效的 CSS 重复选择器登记。
- **档案箭头**　改用共享 `IconButton` 展开控件，移除限制实际点击区域的外层容器，保留展开语义和键盘操作。子记录按展开按钮实际宽度对齐。

实施前已按 Modern Web Guidance 完成搜索与指南获取。

## 二、回归覆盖

新增 16 条违规样例及对应合法反向夹具，覆盖审查点名的真实调用结构、独立画布、相邻操作、树深和列宽。

维护了以下交互回归断言：

- 笔记标签结果选中、右键菜单关闭回焦。
- 大纲悬停反馈和同名标题定位。
- 档案箭头展开、折叠、键盘操作及标签保持。
- Git 文件选择、筛选、暂存及历史行布局和交互反馈。

## 三、待验命令

**以下均未运行，请 Lead 在整合候选上串行执行。**

```bash
node --test --test-concurrency=1 scripts/ui-author-fixtures.test.mjs scripts/ui-author-vendor.test.mjs
node scripts/check-ui-authors.mjs
pnpm exec vitest run plugins/versioning/test/workbench-motion.test.tsx
pnpm exec vitest run plugins/notes/test/archive-browser.test.tsx
pnpm exec vitest run plugins/notes/test/crossfade-views.test.tsx
pnpm e2e tests/e2e/knowledge/editor-parity-shell-mounts.spec.ts -g 'YAML 标签筛选列出匹配笔记并能跳转'
pnpm e2e tests/e2e/knowledge/editor-s3-properties.spec.ts -g 'B10'
pnpm e2e tests/e2e/workflows/archives-tabs.spec.ts -g 'E01|E02'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'AR-16'
pnpm e2e tests/e2e/workflows/versioning-ux11.spec.ts
pnpm lint
pnpm typecheck
```

## 四、未交付项与边界

- 按派发单禁止启动验证，未取得测试、浏览器交互、视觉或粗指针实际命中测量结果。当前提交尚不能登记为验收通过。
- 核心 `content-controls.css`、chip、Mail 分隔条及粗指针触摸旅程由另一实施者负责，本提交未修改。
- 作者门禁采用静态 JSX 与选择器关联分析，生产导入闭包的误报、漏报仍需 Lead 实测确认。

已使用 `git commit --only` 明确列出本票文件。提交后工作区干净，未派发、未安装、未构建、未操作远端、未读取真实凭据。