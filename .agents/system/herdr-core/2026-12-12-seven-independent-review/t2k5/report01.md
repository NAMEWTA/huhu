# t2k5 独立审查返工回执

**身份**　t2k5 · controls 实施者 · Codex  
**任务**　P1-01 公共控件实现及接口清理，涉及 UI09 AC1、AC2、AC5、AC6。  
**状态**　已独立提交，待 Lead 集中复验。

## 一、提交

- 分支 `batch/recheck-controls`
- 基线 `2772cebf47b865a15b17b0605852a8e15ce20159`
- 提交 `af4064392f7216de0f08da17add4fa962f9ebd9a`
- 提交说明 `fix(ui): 收窄公共控件入口并统一行选择、录入和分隔条反馈`
- 157 个文件，新增 1,723 行，删除 2,245 行。
- 使用 `git commit --only` 指定本人修改文件，提交后工作区干净。

## 二、实施覆盖

| 范围 | 已交付内容 |
|---|---|
| 公共接口 | 根入口与 `/controls` 共用窄接口，移除底层 Popover 转出，收紧外观参数及运行时透传 |
| 保险箱 | 条目及账号行采用共享具名变体，移除私有悬停、选中及边框绘制 |
| 邮件 | 列表及文件夹选择反馈、分隔条视觉反馈归入共享控件 |
| 任务 | 快速录入表单、输入焦点、提交忙碌状态、分隔条及滑动行归入共享控件 |
| 收件箱 | 快速捕获、选中反馈、滑动删除及触发点回焦归入共享控件 |
| 同类越界 | 同步处理工作台及其余插件的按钮、图标、菜单、浮层、表格、选择控件和分栏消费方 |

已按 `zh-modern-web-guidance` 执行 search 与 retrieve。保留业务侧草稿、输入法合成、栏宽计算、拖动事务及操作回调。

## 三、测试代码

- 增补公共入口类型反例、运行时外观拦截、分隔条几何参数及滑动删除回焦单测。
- 增补任务快速创建在途忙碌状态及防重复操作断言。
- 扩展双宿主 `ui09-focus-token.spec.ts`，覆盖任务标题和收件箱输入框的 2→4→2px 焦点传播、选择器键盘打开及 Esc 回焦、焦点环与提交按钮对比度。

## 四、待 Lead 串行复验

**以下均未运行。** 按授权交由 Lead 在整合候选上执行。

```bash
pnpm typecheck
pnpm lint
node --test --test-concurrency=1 scripts/ui-author-fixtures.test.mjs
pnpm exec vitest run packages/ui/test/native-author-controls.test.tsx
pnpm exec vitest run packages/ui/test/swipe-action-row.test.tsx
pnpm exec vitest run packages/ui/test/theme.test.ts
pnpm exec vitest run plugins/tasks/test/task-quick-add.test.tsx
pnpm exec vitest run plugins/tasks/test/column-separator.test.tsx
pnpm exec vitest run plugins/tasks/test/task-rows.test.tsx
pnpm exec vitest run plugins/inbox/test/inbox-navigation.test.tsx
pnpm e2e tests/e2e/workflows/ui09-focus-token.spec.ts
pnpm e2e tests/e2e/workflows/ui09-contributions.spec.ts
pnpm e2e tests/e2e/workflows/t3-ui-06-modules.spec.ts
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '分栏可拖动且窄屏返回保留焦点'
pnpm e2e tests/e2e/workflows/inbox-ux08.spec.ts -g '窄屏命中、键盘返焦与批量撤销'
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g '快速收集|键盘完成|创建写入失败'
pnpm e2e tests/e2e/workflows/tasks-ux06.spec.ts
pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g '所选第三个账号|保险箱条目行'
```

另需复验受影响的工作台、HomeCLI、SSH 单测及双宿主视觉矩阵。

## 五、作者门禁交接

请 Lead 在现有作者检查及正反夹具中补入：

1. 两个公开入口的直接导入、别名、命名空间、属性展开及底层原语转出。
2. `className`、`style`、`iconClassName` 和任意图标尺寸等外观越权。
3. 业务祖先下的元素、属性、伪类及 `:is()`、`:where()` 组合选择器重绘。
4. 滑动行内部节点、分隔条反馈、输入框固定焦点宽度等生产反例。
5. 合法布局容器、具名变体、业务数据属性和几何坐标的正向夹具。

## 六、未交付项

脚本门禁、作者夹具、整合验证、视觉取证及最终放行结论归 Lead。未修改 scripts、engine 或其他 E2E，未操作远端、读取真实凭据、安装依赖、构建或派发 worker。

**P1-01 实现已提交，验收仍待复验。AC6 需与 Lead 的门禁修改共同闭环。**

Lead 已收取 af4064392 并合入，门禁与实际 UI 集成由 Lead 继续核验。
