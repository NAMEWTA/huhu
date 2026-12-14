# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report07.md
- 执行结果 — blocked，源码修正与三项 CSS 检查已完成，定向单测等待共享锁

## 成果与运行指针

`t3/frame` 从 `0559f477` 推进至 `ef04777a`，工作区干净。修复 Lead 日志中的 27 处类名问题。此前全量单测、类型检查、knip 和构建已由 Lead 在原候选上完成。 [原 lint 日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/lint.log)

| 范围 | 修正与依据 | 提交 |
| --- | --- | --- |
| 外观密度 | 把 `appearance.css`、`AppearancePage.tsx` 和单测中的密度类统一为 `shell-appearance-density*`。样式选择器与 JSX 同批切换。代码与测试已无旧选择器，现行 E2E 通过单选角色、名称及密度状态定位。 | `d1b054d5` |
| Notes 阅读表格 | 在 `vendor.ok-host` 内用 `[class~="tableWrapper"]` 匹配 vendor 表格包装层。属性与原类选择器的特异性相同，仍由阅读模式、非可编辑节点与零特异性的 `:where([class~="ok-root"] *)` 限定。 | `914badfa` |
| 插件详情和工作台导航 | 删除旧类 `shell-plugin-detail` 与 `shell-drawer-item`。当前插件详情由 `hu-card` 和 `hu-plugin-detail-top` 提供样式，导航行由 `.shell-drawer-nav > button` 提供网格、当前项和粗指针热区。对照原型中的详情卡和导航行格局，沿用现行共享样式。抽屉单测在命名导航内验证按钮顺序、当前项及焦点。 | `37a57701` |
| 知识检索加载 | 文档和会话检索共用一条纯文字 `p[role="status"]`，复用 DataTable 的状态呈现方式和知识页已有的辅助文字样式。删除两个渲染分支中的骨架占位，各结果的淡入淡出、缓存命中及错误提示仍沿原查询路径。单测分别延迟文档、会话回执，检查加载提示为纯文字并在结果返回后清除。 [票 03](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/03-data-and-reading-tables.md) · [D7](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md) | `ef04777a` |

### 已运行的验证

- `node scripts/check-css-classes.mjs` 通过，项目 CSS 类 1700 个。
- `node scripts/check-css-ownership.mjs`、`node scripts/check-css-duplicates.mjs` 通过。
- 九个改动文件的 oxfmt、改动 TS／TSX 文件的 `oxlint -c oxlint.json` 及 `git diff --check 0559f477..HEAD` 通过。
- Modern Web Guidance 用于核对选择器特异性与可访问加载状态。

四个定向单测文件因 Lead 的全量 E2E 持有 `/home/wta/projects/huhu/temp/dev/verify.lock`，排队超过 16 分钟仍未获得锁。已撤下本任务的等锁进程。E2E 继续使用已有产物运行。 [全量 E2E 日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log)

## 未运行的验证

定向单测未运行。验证窗口释放后，需逐个执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。

- `packages/workbench/test/appearance-density.test.tsx`
- `packages/workbench/test/app-shell-motion.test.tsx`
- `packages/workbench/test/system-motion.test.tsx`
- `plugins/notes/test/crossfade-views.test.tsx`

本轮全量 lint、全量单测、E2E、构建、打包、类型检查及视觉验收也未运行。

## 阻碍与接续

Lead 可使用含此次提交的新产物复跑以下真实入口。现有 E2E 使用界面名称与角色定位密度控件。知识检索的瞬时加载与清除断言已写入定向单测。

| 规格与用例 | 覆盖 |
| --- | --- |
| `tests/e2e/workflows/t3-ui-02-appearance.spec.ts` ·「T3 外观三档密度重开、换 Vault 与失败回退」 | 密度操作、状态回执及重新打开 |
| `tests/e2e/knowledge/knowledge-combined.spec.ts` ·「M11 组合 2 同名双机历史撤权后，MCP 与 CLI 仍按同一准确版本读取 Wiki」 | 从命令面板发起知识检索、显示结果及读取准确版本 |
| `tests/e2e/workflows/t3-ui-03-tables.spec.ts` ·「T3 Notes 阅读表对齐并保留编辑行为」 | vendor 表格的阅读样式与恢复编辑 |
| `tests/e2e/workflows/t3-ui-04-shell.spec.ts` ·「T3 工作台及设置左抽屉 819／820、归焦与减少动态」 | 导航行和抽屉归焦 |
| `tests/e2e/workflows/t3-ui-06-modules.spec.ts` ·「T3 插件中心、网关及健康中心的入口和状态」 | 插件详情及操作 |

## Lead 验收

- 2026-12-05 Lead 收到；四个单测与 lint 复跑在全量 E2E 结束释放锁后由 Lead 串行执行。manifest 记 `done`，接 task08（全量 E2E 失败，第一批）。
