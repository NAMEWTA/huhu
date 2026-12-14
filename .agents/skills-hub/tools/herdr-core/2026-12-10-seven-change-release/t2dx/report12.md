# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task12.md`
- 完成情况 — UI07 资料库菜单、壳层导航与分隔条、品牌首页和通知列表已采用共享控件。定向用例 61 项通过。
- 检出 — `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，`batch/seven-shell-controls`，从已包含 `50f2a0ab` 的 `f13e8e40` 开始。交付 HEAD `5a87543ee15e514a78b14ad05b48629a9766a8c8`，工作树干净。

## 提交和行为

- `e3c5412d` 将资料库菜单接到 `ActionMenu`。分组标题对辅助技术可见，最近项提供路径提示，当前库禁选，保留 `vault-name`、`vault-menu`、`vault-recent-item`、`vault-open-other`、`vault-close`。选定后等菜单退场，仅结算一次。原生目录选择进行中锁住再次打开。切库沿用原工作台切换入口和写入检查，干净路径直切，脏稿和备份继续走原业务判定。
- `be310cb7` 将模块 rail、标题栏品牌首页和通知项换用 `ContentButton`。rail 保留每个实际按钮的转场起点、`data-module-id` 与当前项，通知保留研判已读状态的 `data-read` 和原打开回调。壳层分隔条采用 `AdjustableSeparator`，只处理起始 `pointerId`，以 `data-resizing` 标识指针拖动。壳层通过 `onPreviewChange` 管理预览，正常释放提交一次，取消与捕获丢失回到起始宽度且零持久化。键盘调整和双击还原仍在共享组件内。
- `0b701079` 补壳层指针隔离、取消、捕获丢失、正常释放和窄窗移除分隔条后的焦点回交。另测菜单路径描述、当前项禁选、退场期间拒绝重复动作，以及通知打开后调用 `markRead` 并显示服务端读回状态。
- `5a87543e` 加强 Mail 真正账号分栏的定向用例。分别核对其他指针的 `pointerup`、`pointercancel` 和 `lostpointercapture`，原指针丢失捕获后宽度还原且零写入，以及正常释放后追加 `lostpointercapture` 仍只保存一次。沿用 Mail 父层的预览和提交逻辑。
- 主检出已在 `c746dc2b` 合入前两笔。Lead 的 `6b75e363` 已把 `shell.css`、脚本、HomeCLI 夹具和跨宿主 spec 接到 `[data-shell-rail-item]`、`[data-vault-switch-trigger]`、`.shell-notice-copy` 等实际入口。回执 HEAD 含后续测试提交，供 Lead 合入。

## 定向验证

每次在共享验证锁内运行一个 `pnpm exec vitest run <文件>`。

| 文件 | 结果 |
| --- | --- |
| `packages/workbench/test/app-shell-motion.test.tsx` | 21/21 |
| `packages/workbench/test/vault-switch.test.tsx` | 6/6 |
| `packages/workbench/test/system-motion.test.tsx` | 15/15 |
| `packages/ui/test/anchored-popover.test.tsx` | 7/7 |
| `plugins/mail/test/pane-save.test.tsx` | 8/8 |
| `plugins/tasks/test/column-separator.test.tsx` | 4/4 |

`git diff --check f13e8e40..HEAD` 通过，10 个改动 TS/TSX 文件语法解析通过。网关既有用例仍输出 React `act` 和 JSDOM `<search>` 提示。

## Lead 的集成证据

- `6b75e363` 对应的 Electron 记录中，UX04 干净库无重载切换及两条 C06 双稿和迟报路径通过。[ui07-vault-rail.log](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui07-vault-rail.log)
- Mail 四条真实分栏旅程通过，涵盖拖动、焦点、重开读回、写权限及写入失败重试。同批的 SSH P05 停在 `ArrowDown` 后等待操作菜单，另行跟踪。[ui07-separator.log](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui07-separator.log)

## 未运行

实施检出未运行 E2E、构建、截图、全仓 lint 或类型检查。其余真实验收入口是 `tests/e2e/shell.spec.ts` 的「03/04 转场」和「06 工作台导航抽屉」，`tests/e2e/workflows/h5-navigation.spec.ts` 的 320、390、819、820 像素断点，及 `tests/e2e/workflows/acceptance.spec.ts` 的「顶栏资料库菜单」与「AU03 任务提醒」。
