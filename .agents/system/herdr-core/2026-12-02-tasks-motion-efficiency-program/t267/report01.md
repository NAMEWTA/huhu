# Task 01 · mo09 审查修复回执

状态为完成。分支 `feat/wave-motion-adopt`，基线 `56a8373f15fc6f74dbbc0ba9cd98070a854ecec1`，修复提交 `6dabf9009ee2e7e4c76ac02bb72bc2cd3073a6ee`。提交包含业务源码、定向回归单测和 3 个 Playwright spec 的更新。

## 逐项修复

1. **Safe 离场当帧脱敏并锁库。** `CrossfadeSwitch` 把活动状态传给保留的 React 子树。离开 Safe 的提交立即卸载已解锁工作区及其对话框，中止目录与密码读取。同一帧用当前会话发起 `safe.lock`。会话门控跨组件卸载保留，快速返回仍等待原会话锁定，失败时保留脱敏状态并显示重试入口。手动锁定和外部锁定事件沿用原有入口。回归覆盖完整动效的离场层、减少动效的直接卸载、待回执快返和已中止的迟到复制。
2. **Safe 删除行。** 条目和账户收到成功回执就从本地目录投影移除，收到的账户版本用于后续写入。收缩行仅保留原位置的不可交互快照，回调释放快照并重新读取目录。旧的在途目录响应无法覆盖删除结果。回归覆盖回执前保持原行、回执后收缩、收缩结束无回弹、目录重读失败及拒收保留原行。
3. **Safe 读取忙态。** 编辑或删除弹窗隐藏详情时，中止并释放当前密码读取的所有权，清除忙态。只有仍拥有请求的完成分支才能变更忙态。回归验证关闭两种弹窗后可重新显示或复制，旧请求的迟到响应不会显示明文或清除后续请求的忙态。
4. **Mail 700px 阅读区。** 共享主从区的测量对象是 `.hu-mail-workspace`，与 `@container mail` 使用同一宽度。分栏从 700px 开始，低于 700px 使用推入。单测在内部区宽仅 560px 时核对模块宽 650px、699.5px、700px 及宽窄往返的会话选择和滚动。Playwright 补充跨断点保留阅读状态和撰写主题的断言。
5. **Mail 草稿附件直接移除。** 恢复可见「移除」和「移除附件 <名称>」的无障碍名称。将行高收缩从 `SwipeActionRow` 提取到共享 `CollapsibleRow`，草稿回执成功后才收缩。回归覆盖移除前的入口、挂起回执、收缩期间的临时行以及完成后行消失。
6. **Ledger 窄屏筛选草稿。** 账户、类型、搜索、日期和高级条件留在对话框内，清除筛选只修改草稿。应用一次更新查询并重置页码和选择。取消按钮、Esc、遮罩共用关闭行为。类型和账户选项保持在原生模态框内，宽屏类型和账户仍即时筛选。回归覆盖三种取消方式、弹窗清除及一次应用提交。
7. **Ledger 导入核对与取消。** 保存映射时在同一账本写入中基于现有预览合并当前行覆盖，保留先前的跳过、时间消歧、手工映射和可用行的勾选。返回核对和返回修改文件来源均保留预览，确认更换来源或显式取消才请求释放。取消失败仍可继续核对、导入或重试。回归覆盖失败写入保留预览、保存映射后保留核对和选择、来源往返、取消失败重试及已释放预览的幂等取消。
8. **Safe 容器样式。** 去除已经没有查询引用的 `safe-workspace` 容器名，保留等价的 `container-type: inline-size`。静态核对确认宽度约束与选择器作用范围保持一致。

## 实际验证

以下命令分别在 `/home/wta/projects/huhu/temp/dev/verify.lock` 下串行运行。9 个定向测试文件共 81 个用例通过。

| 命令 | 结果 |
| --- | --- |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/safe/test/personal-workspace.test.tsx` | 12 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/mail/test/motion-adoption.test.tsx` | 4 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/mail/test/composer-attachments.test.tsx` | 1 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx` | 8 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ledger/test/import-engine.test.ts` | 4 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/swipe-action-row.test.tsx` | 17 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/crossfade-switch.test.tsx` | 9 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/master-detail-pane.test.tsx` | 17 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx` | 9 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --dir packages/ui typecheck` | 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --dir plugins/safe typecheck` | 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --dir plugins/mail typecheck` | 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --dir plugins/ledger typecheck` | 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec oxfmt --check <26 个改动文件>` | 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec oxlint -c oxlint.json <26 个改动文件>` | 通过 |
| `git diff --check`、`git diff --cached --check`、`git show --check --oneline HEAD` | 通过 |

已执行 `zh-modern-web-guidance` 的 `search` 和 `retrieve`，复用项目的容器、收缩和模态框原语。桌面端使用 Electron 44.9.1 随附的 Chromium 152.0.7977.167。[Electron 44.9.1 发布记录](https://releases.electronjs.org/release/v44.9.1)

## 未运行验证

按派发单仅更新以下 Playwright 用例，留给 Lead 运行。真实 Electron 与独立 Web 的浏览器行为和视觉结果尚未执行验收。

| Spec | 用例 |
| --- | --- |
| `tests/e2e/workflows/safe-tags.spec.ts` | 保险箱离场当帧清除明文，锁库回执前快返也无法复用会话 |
| `tests/e2e/workflows/mail.spec.ts` | 邮箱账号行独立刷新与管理两个账号，分栏可拖动且窄屏返回保留焦点 |
| `tests/e2e/workflows/mail.spec.ts` | 桌面邮件用原生选择结果导入受管附件，重开草稿后可移除 |
| `tests/e2e/workflows/ledger.spec.ts` | L3 独立 Web 导入四种账单、保留真实重复消费并导出筛选结果 |
| `tests/e2e/workflows/ledger.spec.ts` | U05 桌面与 Web 组合类型和账户多选，CSV 沿用当前筛选 |

全量单测、全仓类型检查、全仓 lint、构建、`pnpm knip`、打包、开发服务器及视觉截图取证均未运行。此任务的验证进程已退出。

## Lead 验收

- 2026-12-02 17:14 Lead 核对：`6dabf900` 已落在 `feat/wave-motion-adopt`，9 个单测文件 81/81 通过，4 包 typecheck、oxfmt、oxlint 与 diff 检查全绿，且抽出了复用的 `CrossfadeSwitch` 活动态传递与 `CollapsibleRow`。派发新鲜 reviewer 复审 `56a8373f..6dabf900`，通过后即可将 `feat/wave-motion-adopt` 合入 `main`。回收 `t267`。
