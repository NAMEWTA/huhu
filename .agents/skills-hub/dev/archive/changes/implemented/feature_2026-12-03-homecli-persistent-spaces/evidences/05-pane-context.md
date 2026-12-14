# 05 在跨工作树分栏中切换焦点和工具 · 验收报告

**整合验收通过（Linux）。** 实现位于 `hc/views`：`54182390`（按原窗格恢复焦点与工具作用域）、`ccb20fd0`、`6de7ba87`（跨检出审查与历史定位用例）、`2810e9f7`（桌面会话列表补回进程代次，修复历史定位误判分栏已变化）、`a2371ce5`、`3003789f`（审查夹具、启动器焦点归还与历史重选），视觉对齐 `e32c1caf`、`237cb05f`、`fae9769a`、`ad22d464`，均已合入最终候选。

## 分支与整合验证（2026-12-04，Linux，Lead）

| 条件 | 结果 |
| --- | --- |
| 两份检出同名不同内容，三种入口切换焦点 | 「hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格」通过：两栏的 `review.diff` 请求与响应分别只返回本检出的 `src/same.md`，选中后差异内容各自正确；新启动 cwd 跟随焦点检出；移除检出后工具停在不可用提示。 |
| 草稿、滚动、键盘与窄窗 | 「hc05 窄窗收起辅助栏、键盘换栏和交换后保留终端，重载找回最后焦点」通过，两侧草稿、终端实例与焦点在交换与重载后保留。 |
| 从所选检出恢复历史、接回活跃会话 | 「hc05 从所选工作树恢复原生历史并按新进程定位原分栏」与 shell「homecli 历史：Claude 与 Codex 在原目录创建独立分支，恢复原会话并定位分栏」通过。曾经的失败根因是 `homecli.sessions.list` 未返回 `generation`，界面把同一分栏判为已变化；`2810e9f7` 修复，引擎单测核对列表代次与 `history.locate` 回执一致。 |
| 文件、图谱与 Vault 同步对比往返 | 「hc05 Home CLI 与 Vault 同步对比来回切换，分别恢复差异文件和原终端」通过，原 Git HEAD、所选文件与终端草稿保留。 |
| 既有入口 | shell「Agent 文件面板按两个 Space 开文件，并从授权仓库建立和打开 worktree」改为两段式 Escape（先收起预览、再关文件栏，焦点回到「文件」页签）后通过；UX10 启动器关闭后焦点在入口重新可用时归还。 |

整合头 `92475f36`：homecli 六个 spec 47 项与 shell／acceptance／workbench-baseline 的 homecli 子集 23 项全部通过（1 项按平台跳过）。[运行](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/int-09/summary.txt) · [子集](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/int-09b/summary.txt)

## 视觉对照

`stage3-files`、`stage3-files-dark`、`stage3-changes`、`stage3-graph` 在第七轮无 P0。保留的 P1：窗格标题栏的分栏、最大化与搜索按钮（既有工作台能力）、变更分支行的「提交…」与刷新（v5 无常驻提交表单，提交仍经确认框）、图谱比较基线文案折行。[第七轮评审](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r7/b1.md)

## 最终候选补充（`1cf89f5d`）

- 全量运行中 U0、UX08 的 Web 入口在 800×700 视口里无法拖动上下分栏：原型 v5 的 Space 标题区让画布只剩 325px，低于两个 174px 窗格。`6e55a899` 把窗格最小高度降到 150px（标题与目录行约 57px，仍留四行终端），UX08 在需要第二次拖动的步骤把 Web 视口调到 760px 高。两项复验通过。[运行](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/fx-c2/summary.txt)
- 原型 v5 第八轮：`stage3-workbench`、`stage3-workbench-dark` P1，差异是窗格工具区的既有布局控件与终端右上角的查找图标。[第八轮评审](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r8/b3.md)

[任务与验收条件](../tasks/05-pane-context.md)
