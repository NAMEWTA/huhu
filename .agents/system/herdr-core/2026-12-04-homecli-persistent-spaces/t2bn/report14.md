# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task14.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task14.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report14.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

已在 `hc/frame` 提交 `28ca65e4116249bd927c332c072b6e6d18e0e4d2`，基线 `b7dc6f84`，工作区干净。Lead 的 int-08b 在 shell 退出后从可见标签查找「已结束」，预期 1 个标签，实际为 0。上一轮将状态移入了 `title`，两处可见文本断言「已结束」「运行中」都需要标签渲染状态。 [Lead 日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-08b/e2e.log)

- 本机标签复用该窗格的 `SessionMarker`，显示简短文字与状态形状。分栏标签仍由首栏提供名称和程序图标，状态取当前或该标签记住的窗格。已退出优先于残留的等待信息，标签仍有「已结束」和完整提示。当活跃会话等待用户时，现有回归用例仍可通过可见状态元素上的 `session-waiting` 定位。 [标签投影](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:1056) · [状态组件](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/SessionMarker.tsx:3) · [v5 状态形状与文字](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L110-L116) · [规格 §5](/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md:79)
- 状态放在标签文字后，同一胶囊内保持单行。宽度不足时名称收缩并显示省略号，状态与关闭按钮保留自身宽度。标签的可访问名称仍使用完整栏组名称，`title` 保留活动窗格的名称、地址与状态。 [胶囊样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/homecli.css:42) · [v5 标签外框](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L445-L463)
- 定向单测覆盖从运行到退出、退出码 7、旧终端移除、另一标签可切换，以及右栏等待时胶囊状态可见。授权的 shell 用例增加状态文字可见及单行样式断言。 [退出单测](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/test/workbench-motion.test.tsx:1118) · [shell 用例](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/shell.spec.ts:2950) · [五个改动文件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task14/files.txt)

### 已运行的验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`，39 项通过。 [单测日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task14/workbench-motion.log)
- 同一验证锁下串行执行 `volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .`，退出码 0。改动文件 oxfmt、改动 TS／TSX 文件 oxlint、Git 差异空白检查通过。 [验证附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task14/)
- 依据 Modern Web Guidance 核对单行溢出和标签语义。目标为 Electron 44.9.1／Chromium 152.0.7977.167。

### Lead 待运行用例与重拍状态

| Spec | 用例名 |
| --- | --- |
| `tests/e2e/shell.spec.ts` | homecli：shell 里 exit 之后，会话标记为已结束（带退出码），不再提供终端；其他会话不受影响 |
| `tests/e2e/workflows/workbench-baseline.spec.ts` | 普通 Herdr 事件拆分中文与 emoji 时，工作区标签和输出仍准确 |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点 |
| `tests/e2e/visual-stage3.spec.ts` | 同步下述名称断言后，重拍 `stage3-workbench`、`stage3-workbench-dark`、`stage3-files`、`stage3-files-dark`、`stage3-space-menu`，核对胶囊单行及「需要处理」。 |

### 未运行的验证

E2E、实机截图及并排验收由 Lead 执行。构建、打包、全量单测、全仓类型检查及 lint、`pnpm knip` 未执行。

## 阻碍与接续

票面范围内的实现、单测和 shell 用例已提交。视觉 spec 的 `splitProject` 仍要求整个胶囊的文本恰好等于名称，新增可见状态后该断言会失败。该文件超出本票写入范围，截至回执发布未收到扩范围授权。合入验收前请将这一条断言移到下方已有的 `label` 定位器，保留现有的单行、宽度及可访问说明断言。 [视觉 spec 的现有断言](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:255)

## Lead 验收

2026-12-04 Lead：与 t2bk task17 合并为 `92475f36`。workbench-motion 39 通过、两包 tsc 通过；homecli 六 spec 47 全过；子集 23 过 1 跳过（含 shell :2950 与 Herdr 事件用例）。截图 23 项中 13 项夹具失败：tabstrip 标签可见文本变为「需要处理开发环境 · 2 栏」，visual-stage3.spec.ts:255 的 toHaveText 与 :256 的 label 定位不再成立。[运行](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/vis-07/)。转 task15。
