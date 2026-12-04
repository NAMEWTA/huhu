# Report 02：mo07 — StepFlow 分步原语与邮件“添加账户”三步引导

## 1. 任务身份核对

| 项 | 值 |
| --- | --- |
| 共享根 | `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program` |
| 终端地址 | `t25x`（`claude-mo-home`） |
| 派发单 | `task02.md` |
| 回执 | `t25x/report02.md` |
| 工作目录 | `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-b` |
| 分支 | `feat/wave-motion-b` |
| 最终 commit | `9f6eb65053e7d755561743c891dc325b3c8e59ff`（单个提交，工作树干净） |

## 2. 执行状态：`done`

代码、单测、E2E spec 均已提交。E2E 只写未跑；其余未运行项见第 5 节。没有修改 `motion.tsx`、`Dialog.tsx`、`tokens.css`、`overlays.css`、`packages/workbench/*`、`plugins/tasks/*`、`plugins/inbox/*`、`.agents/dev/changes/`。

### 改动清单

- 新增 `packages/ui/src/components/StepFlow.tsx`、`packages/ui/src/styles/components/step-flow.css`；`index.ts` 末尾追加一行导出，`styles/index.css` 在 `sortable.css` 之后追加一行导入。
- `plugins/mail/src/ui/MailAccountDialog.tsx`：添加邮箱改为三步；`mail.css` 增加 `hu-mail-step`、`hu-mail-summary`。
- 测试：`packages/ui/test/step-flow.test.tsx`（8 例）、`plugins/mail/test/account-dialog.test.tsx`（19 例）；E2E：`tests/e2e/workflows/mail.spec.ts` 改写原“认证失败保留输入…”用例的添加流程，并新增三步流程用例。

### 与派发单不同或需 Lead 知悉的决定

1. **`MailOAuthControls.tsx`、`MailModule.tsx` 没有改动。** 现有的 `onSaved(accountId)` 回调与 `valid()` 校验已足够承载新流程，不为改而改。
2. **OAuth（Gmail / Outlook）分支只有两步（账户信息 → 验证连接）。** 引擎在授权完成时自己保存账号并通过 `onSaved` 回调，没有“选择文件夹”这一步；步骤条随之显示 1/2、2/2。离开第 2 步（上一步）会卸载 `MailOAuthControls`，其清理逻辑取消等待中的授权会话。
3. **修复认证（repair）保持单页表单，** 按钮名“测试新认证 / 保存新认证”、标题“修复邮箱认证”不变，`mail.spec.ts` 里已有的修复用例无需改动。
4. **对话框标题仍为“添加邮箱”**，因为 `ux-matrix.spec.ts`、`visual-audit.spec.ts`、`workbench-pages.spec.ts` 都以此名定位对话框；它们只打开并按 Escape，与新流程兼容，未修改。
5. **所有步骤同时挂载**（离开的步骤 inert + aria-hidden），所以密码仍在 DOM 输入框中、不进入 React state，返回上一步时草稿（含密码输入框的当前值）保留，与旧实现一致。
6. **表单 `noValidate` + 每步自行校验：** 第 1 步用 `checkValidity()` 逐个检查，第一个无效项获得焦点并 `reportValidity()`；无效项在“收发服务器”折叠区内时先展开。
7. **认证被拒（`details.reason === "authentication"`）：** 留在第 2 步显示“…返回上一步修改凭据后重试”；点“上一步”时焦点经 `focusTarget` 落到密码框，密码框通过 `aria-describedby` 带有错误描述，直到用户修改任一输入。

## 3. 导出的 TypeScript 签名与样式类名

### `packages/ui/src/components/StepFlow.tsx`（经 `@huhu/ui` 导出）

```ts
export interface StepFlowStep {
  id: string;
  label: string;
}

export interface StepFlowProps {
  steps: readonly StepFlowStep[];
  activeStep: number; // 越界时夹取到 [0, steps.length - 1]
  renderStep(step: StepFlowStep, index: number): ReactNode;
  focusTarget?(index: number, panel: HTMLElement): HTMLElement | null | undefined;
  ariaLabel?: string; // 默认 "步骤"
  className?: string;
}

export function StepFlow(props: StepFlowProps): JSX.Element;
```

行为约定：

- 步骤条：`<ol aria-label>`，每项 `<li aria-current="step">` 文本为 `i/N label`；另有一个视觉隐藏的 `aria-live="polite"` 播报“第 i 步，共 N 步：label”。
- 所有步骤同时挂载在同一网格格内（高度取最高的一步，弹窗尺寸不随步骤变化）；每个步骤是 `role="group"`，`data-step=<id>`、`data-position=before|active|after`。非当前步在同一次提交中带 `inert` 与 `aria-hidden="true"`。
- 换步后焦点优先级：`focusTarget` → 该步内 `[data-step-focus]` → 该步第一个可聚焦控件 → 该步容器（`tabIndex=-1`）。首次挂载不抢焦点。
- Dialog 的标题与底部操作区在 StepFlow 之外，换步时固定不动。

### 样式类名（均在 `step-flow.css`，仅用 token）

`hu-step-flow`、`hu-step-flow-steps`、`hu-step-flow-step`（`data-state`=todo|current|done）、`hu-step-flow-bar`、`hu-step-flow-label`、`hu-step-flow-live`、`hu-step-flow-viewport`、`hu-step-flow-panel`（data-position）、`hu-step-flow[data-reduced]`。

动效：panel 的 `transform` 与 `opacity` 以 `var(--motion-move)`（220ms）`var(--ease-out)` 过渡；`visibility` 延迟同一时长，使离开的步骤动画结束后也退出 Tab 序列。减少动效时（系统或工作台，经 `useMotionPolicy().reduced`）`data-reduced` 使 transition 为 none，直接到终态。聚焦环：viewport 只在横向裁剪并留 4px（`overflow-clip-margin`）。

### `MailAccountDialog`（签名不变）

```ts
export function MailAccountDialog(props: { repair?: MailAccount; onClose(): void; onSaved(accountId: string): void }): JSX.Element;
```

添加模式的按钮：取消 / 上一步 /（下一步｜验证并继续｜保存邮箱）。一致性规则落点：

| 规则 | 实现 |
| --- | --- |
| 改任一连接输入使旧验证失效 | `change()`、密码 `onChange` 都调用 `invalidate()`：abort 进行中的测试、清 `connection`、对旧 `setupId` 调 `cancelSetup`，第 3 步回退到第 2 步 |
| 迟到的旧响应被丢弃 | `testing.current !== controller` 时不应用结果，并对它带回的 `setupId` 调 `cancelSetup` |
| 关闭/取消释放进行中的验证 | `close()` 与卸载清理都走 `cancelActivity()`（abort 请求 + `cancelSetup`） |
| 忙时重复点击 | `testing.current`/`saving.current` 守卫；主按钮 `loading` |
| 上一步 | 保存中禁用；验证中点上一步会先 `invalidate()` |

## 4. 已运行的验证

均通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 串行，每次一个文件。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/ui/test/step-flow.test.tsx` | 8 / 8 通过 |
| `pnpm exec vitest run plugins/mail/test/account-dialog.test.tsx` | 19 / 19 通过 |
| `pnpm exec vitest run plugins/mail/test/pane-save.test.tsx`（受影响的既有用例） | 6 / 6 通过 |
| `tsc --noEmit -p tsconfig.json`，在 `packages/ui` | 我改动的文件无错误 |
| `tsc --noEmit -p tsconfig.json`，在 `plugins/mail` | 我改动的文件无错误；输出中只有 `vendor/cordis` 的既有报错（本任务未触碰，已过滤） |
| `oxlint -c oxlint.json` 针对新增/修改的 tsx 与 `mail.spec.ts` | 无告警 |
| `stylelint` 针对 `step-flow.css`、`mail.css` | 无告警 |
| `check-lint-rules`、`check-ui-colors`、`check-css-layers`、`check-css-classes`、`check-css-ownership`、`check-css-duplicates` | 全部通过 |

单测覆盖：

- StepFlow：`i/N label` 与 `aria-current`、前后位置与 inert/aria-hidden 立即生效、步骤保持挂载保留输入、首次不抢焦点/换步焦点优先级、`focusTarget` 覆盖与回退、越界夹取、减少动效标记、单步。
- 对话框：必填与格式校验留在第 1 步并聚焦（含折叠区内的无效项）、验证成功→选文件夹→只保存一次、选择文件夹后保存、无 INBOX 拒绝、连接被拒留在第 2 步并可重试、认证被拒返回上一步保留草稿并聚焦密码、改输入使旧验证失效并取消 setup、迟到响应丢弃、验证中关闭取消请求、已验证未保存时关闭释放 setup、验证中重复点击、保存重复点击、保存失败可重试、OAuth 两步分支与回退时取消授权、修复路径（含认证被拒）。

## 5. 未运行的验证

- **E2E 未运行（按约定只写不跑）。** 请 Lead 执行：
  - `pnpm e2e tests/e2e/workflows/mail.spec.ts -g '添加邮箱三步流程'`（新增用例）
  - `pnpm e2e tests/e2e/workflows/mail.spec.ts -g '邮件空态保留三栏'`（已改写为三步流程）
  - 建议同时抽跑只打开对话框的 `ux-matrix.spec.ts`（M1-mail-add）、`workbench-pages.spec.ts`（窄屏 480 宽打开添加邮箱后 Escape 焦点回到按钮）。三步弹窗在 480px 宽下的布局只有 E2E/视觉才能确认。
- **真实服务商与 OAuth 凭据边界：** 没有对任何真实邮箱服务商（Gmail、Outlook、QQ、iCloud 等）做连接测试，也没有走真实浏览器 OAuth 授权。单测中的引擎响应是桩，E2E 用的是本地回环 IMAP 夹具（无加密、任意凭据）。真实服务商的认证被拒文案、证书错误、OAuth 回调需要真实凭据和网络，由 Lead 或用户在有授权的环境里验证。
- 未运行：全量 typecheck、全量 lint、构建、打包、`pnpm knip`、全量单测、视觉截图取证。
- 未用 prettier 检查格式（仓库未安装），按相邻文件风格书写。
- 未在真实 Chromium 中目测 220ms 滑动与聚焦环裁剪；jsdom 不执行 CSS 过渡，单测只验证位置属性、inert 与焦点。

### Modern Web Guidance

按仓库自带的 `zh-modern-web-guidance`（2026_11_16-268fb9ea） 先 search 再 retrieve；search 提示有更新版本的 SKILL，本次仍使用仓库内版本。采用的指南：

- `directional-navigation-transitions`：前进/后退使用相反方向的横向位移；只动画 `transform`、`opacity`；不用 View Transitions，因为各步需要同时保持挂载以保留输入，纯 CSS 的位置属性足够，且在 Electron 与 Web 共享代码里没有额外兼容负担。
- `forms`：每个控件有 `label`、正确的 `type`/`autocomplete`；错误通过 `aria-describedby`/`role="alert"` 关联；提交失败时焦点移到第一个无效控件；表单加 `noValidate` 以便由每步自行决定何时校验，不让浏览器气泡跨过隐藏的步骤。
- `motion`：遵循 `prefers-reduced-motion`（经 `useMotionPolicy` 同时覆盖工作台设置），减少动效时直接到终态；动效时长与缓动取自 token（`--motion-move`、`--ease-out`）。
- 离开的步骤使用 `inert` 加 `aria-hidden`，并用延迟的 `visibility` 在过渡结束后移出 Tab 序列；`inert` 在 Electron 捆绑的 Chromium 与 Baseline Widely available 范围内均可用，无需回退。


---
## Lead 阶段核验（2026-12-02 14:04）
- 清单决定：`task02.md` 阶段实施验收通过（`9f6eb650`，3 个单测文件 33 通过、oxlint/stylelint 及 6 项静态检查全过），待阶段一整合候选实机跑通 E2E 与截图验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/07-mail.md`。
- 后续安排：继续在同一终端 `t25x` 派发 `task03.md`（`mo04` 图片共享元素展开与折叠头图原语）。
