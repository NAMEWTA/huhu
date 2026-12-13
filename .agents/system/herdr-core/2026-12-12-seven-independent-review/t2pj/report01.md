# t2pj 独立返工回执

**任务**　七项批次独立审查 P1-01 · HomeCLI 控件归属
**结果**　已完成独立提交，工作树干净，待 Lead 集中复验。

| 项目 | 记录 |
|---|---|
| 分支 | `batch/close-history` |
| 原候选 | `4dd548fe3` |
| 提交 | `f965b82b266ffe84b672ee0821edd66a1e5fe5f1` |
| 改动 | 19 个文件，新增 500 行，删除 130 行 |

## 执行结果

- 本机及目标机历史记录改用共享 `ActionListItem`，由核心管理悬停、焦点和展开背景，固定操作保持独立。
- 机器管理及 HomeCLI 其他原生展开入口统一使用共享 `DisclosureSummary`，保留原生键盘行为、业务信息和窄屏布局，补齐粗指针触控尺寸。
- 作者检查覆盖带独立尾部按钮的历史行、原生展开状态、箭头旋转及内联交互样式。补充违规夹具，保留合法布局和专业绘图反例。
- 更新 HomeCLI 单测，新增独立 E2E `tests/e2e/agents/homecli-control-ownership.spec.ts`，覆盖真实展开、悬停、键盘聚焦、独立固定及 320px、390px 触屏命中。

已执行 Modern Web Guidance 的 `search` 与 `retrieve` 流程。未修改 `content-controls.css`、分隔条及日期相关文件。

## 待 Lead 执行的验证

以下命令均**未运行**，请按资源限制串行执行。

```bash
node --test --test-concurrency=1 scripts/ui-author-fixtures.test.mjs scripts/ui-author-vendor.test.mjs
node scripts/check-ui-authors.mjs
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
pnpm e2e tests/e2e/agents/homecli-control-ownership.spec.ts
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '同名远端历史|窄窗的机器行|机器管理保持当前行'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'homecli 历史固定'
```

## 缺口与同类残留

- Inbox、SSH、Mail、Tasks 仍存在未命名原生 `summary` 的静态尺寸、指针或字体样式。相关位置为 `inbox.css:34,371`、`workbench.css:422`、`mail.css:213,692`、`task-graph.css:168`、`tasks.css:1102`。
- Notes 的 `viewers.css:137` 仍由图片卡片祖先根据 `aria-current` 绘制选中轮廓。以上均超出本票修改授权，留给 Lead 判定及分派。
- 遵照派工单，未启动验证、安装、构建或其他 Agent，未操作远端，未读取真实凭据。生产门禁及实际交互效果尚待复验，暂不宣告放行。