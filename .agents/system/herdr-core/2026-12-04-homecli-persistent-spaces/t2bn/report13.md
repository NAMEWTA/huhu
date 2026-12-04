# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task13.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task13.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report13.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

以 `dca27f43` 为基线，在 `hc/frame` 提交 `0e2bf0825c040ddf98c312d5f3ba26357c1da9c7`，工作区干净。已逐张核对 `stage3-workbench`、`stage3-workbench-dark`、`stage3-files`、`stage3-files-dark`、`stage3-space-menu`、`stage3-parked`。 [第五轮并排图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/) · [七个改动文件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task13/files.txt)

| 项目 | 改动与原型依据 |
| --- | --- |
| 终端标签 | 复用单行胶囊以及既有标签键盘导航。图标与标签文字都取自首个有会话的窗格，活动窗格的会话名、地址和状态放在 `title` 中，可作为标签的可访问说明。长标签只在视觉上以省略号收尾，完整名称仍可读取。工作台夹具断言「开发环境 · 2 栏」完整放在单行，且可访问说明包含等待状态。 [标签内容](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:1055) · [标签样式](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/homecli.css:68) · [原型工作台](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L164-L178) |
| 文件树截图焦点 | 明暗文件预览在打开文件后把焦点还给原活动终端，再断言文件仍选中。已收起状态点击静态空态标题移出焦点，并检查 `ui` 行。 [预览夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:369) · [收起夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:427) · [原型目录与预览](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L92-L103) |
| 侧栏横向溢出 | 项目检出和会话列表的网格列可以缩到容器宽度，长名称交由现有省略样式显示，侧栏滚动容器继续负责纵向滚动。已收起夹具检查机器树的 `scrollWidth` 不超过 `clientWidth`。 [侧栏布局](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/workbench-tools.css:233) · [原型侧栏截断](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L208-L231) |
| 机器管理图标 | 侧栏底部使用 `Server` 图标，设置页的「添加机器」使用 `Plus`。 [机器管理按钮](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HcMachinesDialog.tsx:348) · [原型侧栏底部](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L86-L87) |

### 已运行的验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx`，37 项通过。覆盖焦点切到等待中的右栏后，标签仍显示首栏图标和名称、说明含等待状态，以及机器管理按钮显示机器图标。 [单测日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task13/workbench-motion.log)
- 持同一共享锁串行执行 `volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .`，退出码 0。改动文件 oxfmt、TypeScript 文件 oxlint 与 Git 差异空白检查通过。 [验证附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task13/)
- 通过 Modern Web Guidance 核对单行溢出、布局收缩与焦点。目标为现有 Electron 44.9.1／Chromium 152.0.7977.167。

### Lead 待运行用例与重拍状态

| Spec | 用例名 |
| --- | --- |
| `tests/e2e/visual-stage3.spec.ts` | 重拍 `stage3-workbench`、`stage3-workbench-dark`、`stage3-files`、`stage3-files-dark`、`stage3-space-menu`、`stage3-parked`。共享底部按钮可同轮核对 `stage3-machines`、`stage3-hc-check`。 |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | mo10 HomeCLI 四个终端标签切回时保持原实例与会话<br>hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点 |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换 |
| `tests/e2e/agents/homecli-machines.spec.ts` | hc07 A14 机器管理保持当前行，展示失败原因并重试到已连接 |
| `tests/e2e/workflows/workbench-baseline.spec.ts` | 普通 Herdr 事件拆分中文与 emoji 时，工作区标签和输出仍准确。先更新下述两处断言，再按此用例名筛选执行。 |

### 未运行的验证

E2E、实际截图与第五轮修整后的并排验收由 Lead 执行。构建、打包、全量单测、全仓类型检查和 lint、`pnpm knip` 未运行。

## 阻碍与接续

票内改动已提交。合入前需要同步基线 spec 的两处旧徽标断言。该文件超出票面可写范围，截至发布未收到扩范围授权。按当前代码，第一个旧断言会找不到已移除的 `session-waiting`；第二个无法验证等待是否已清除。Lead 可把两个断言分别改为 `toHaveAccessibleDescription(/需要你操作/)` 与 `not.toHaveAccessibleDescription(/需要你操作/)`，保留原用例的标签名称、HC 等待消息和 UTF-8 分片断言。 [第一个旧断言](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/workflows/workbench-baseline.spec.ts:909) · [第二个旧断言](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/workflows/workbench-baseline.spec.ts:919)

## Lead 验收

2026-12-04 Lead：与 t2bk task16、t2bm task14 合并为 `b7dc6f84`（合并时解决 HomecliModule.tsx 导入冲突，去掉未用的 Badge/TerminalView/MachineTerminalView）。workbench-motion 38、commit-graph 4 通过，homecli 与 ui tsc 通过。homecli 六 spec 47 全过；子集 21 过 1 败：shell :2950「shell 里 exit 之后，会话标记为已结束…」期望工作区标签可见「已结束」，单行标签把状态移到 title 后不再可见。截图 23 全过。[运行](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-08b/summary.txt)。转 task14。
