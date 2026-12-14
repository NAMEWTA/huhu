# t24s · Task 01 派发回执

已完成新 Change 的规格与计划文档。依据为 2026-12-01 的 9 张反馈图、两轮访谈的最终答复及 `v0.0.1` 基线 `a0ffef81b9f6901e734d7bb8070e0fa46cefee20`。执行者为 `t24s`，派发任务状态为 `done`。[任务原文](task01.md) · [Change 行为规格](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md) · [实施计划](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/plan.md)

## 创建与核对的交付文件

Change 内新增 16 份 Markdown，共 366 行。规格与计划分别为 [spec.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md)（108 行）和 [plan.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/plan.md)（41 行）。本派发回执另计 68 行，行数按 `wc -l`。

| 实施票 | 行数 | 完全同名的验收占位报告 | 行数 |
| --- | ---: | --- | ---: |
| [tasks/P00-prototype-confirmation.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P00-prototype-confirmation.md) | 23 | [evidences/P00-prototype-confirmation.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P00-prototype-confirmation.md) | 5 |
| [tasks/P01-window-chrome-and-select.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P01-window-chrome-and-select.md) | 24 | [evidences/P01-window-chrome-and-select.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P01-window-chrome-and-select.md) | 5 |
| [tasks/P02-unified-global-timezone.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P02-unified-global-timezone.md) | 28 | [evidences/P02-unified-global-timezone.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P02-unified-global-timezone.md) | 5 |
| [tasks/P03-tasks-single-status-entry.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P03-tasks-single-status-entry.md) | 21 | [evidences/P03-tasks-single-status-entry.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P03-tasks-single-status-entry.md) | 5 |
| [tasks/P04-homecli-derived-spaces-live-terminal.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P04-homecli-derived-spaces-live-terminal.md) | 28 | [evidences/P04-homecli-derived-spaces-live-terminal.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P04-homecli-derived-spaces-live-terminal.md) | 5 |
| [tasks/P05-ssh-files-and-panels-redesign.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P05-ssh-files-and-panels-redesign.md) | 25 | [evidences/P05-ssh-files-and-panels-redesign.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P05-ssh-files-and-panels-redesign.md) | 5 |
| [tasks/P06-linux-candidate-acceptance.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P06-linux-candidate-acceptance.md) | 33 | [evidences/P06-linux-candidate-acceptance.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P06-linux-candidate-acceptance.md) | 5 |

## 决策对照

| 最终决定 | 对应规格和实施票 | 已写入的验收边界 |
| --- | --- | --- |
| D01、D08 | §1，P00–P06 | 独立 Change，按未发布阶段直接替换，旧组件、样式、能力与断言同批清理。 |
| D02、D03 | R1、R2，P01 | 透明窗控与 Windows 实测触发的二号方案、WCO 两排热区、82 文件/九处样式/专用月年选择器，关闭态两中线分别 ≤1px。 |
| D04、D09 / Q01 | R3，P02 | 仅工作台设置可改时区。未来调度切区重建，已有发生项保全，全体账本跨日重算，两种外部导入保留来源区。 |
| D05 | R4，P03 | 列表唯一三态入口，覆盖键盘、只读、pending、Agent 限制及其他任务视图。 |
| D06、D11 / Q03 | R5，P04 | 从 Agent/Space 聚焦真实终端，校验身份与代次后默认可输入、单租约、关闭只 detach，移除 Peek/固定/已读。 |
| D10、D13 / Q02、Q05 | R6，P04 | 排除 herdr-app 文档读写，最长同机祖先、按 cwd 归组、显式保存、最后退出收起及当前视图收尾。 |
| D07、D12 / Q04 | R7，P05 | SSH 两种文件入口、ZIP、相邻五面板完整覆盖，默认抽屉列表高度 ≥75%，保留权限和文件操作结果。 |

两处实施细节在规格中给了可复验的判据。R3 以设置成功时刻 T 划分补跑区间，附跨午夜的 UTC 算例。R5/R6 对同根保存项、多活跃终端的默认焦点及缺 cwd 时保存目录给出确定顺序。用户点击指定 Agent 时始终以该进程身份为准。[时区边界](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md#r3) · [Space 归属](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md#r6)

## 只读校验

从仓库根实际运行派发要求的命令，退出码为 0。

```sh
node -e 'import("./.agents/skills/dev-verify/scripts/check-evidence.mjs").then(m => console.log(JSON.stringify(m.checkEvidence(".agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair"))))'
```

输出为 `{"count":7,"problems":[]}`。

- 精确核对七个文件名、报告首段和往返链接，39 个清单项全部未勾选。计划的七个节点无环，依赖为 P00 → P01–P05 → P06。`evidences/` 仅有七个普通 Markdown 文件，Change 根无 `evidence.md`。
- 对照源码重新统计第一方 select 标签及索引行号。82 文件、90 个组件调用、105 个原生标签，其中 1 个为封装本身，余 104 个裸调用。用时区数据库核算规格中台北跨午夜和纽约 DST 算例。
- 核对规格、计划、票据、占位报告的本地文件链接、代码行号和自定义章节锚点。预定的 `prototype-review.md` 由 Lead 浏览器走查后写入。现有 `window-chrome.spec.ts` 整个文件限 Windows，P01/P06 已指定单独的 Linux/Web 用例。
- 本执行者业务代码修改 0、业务测试文件修改 0、旧 Change 修改 0。对业务目录和四个旧 Change 的 `git status --porcelain` 输出为空。所有写入限于上表、本 Change 的规格/计划与本回执。

## 必读输入核对

| 输入文件 | 行数 |
| --- | ---: |
| [t24s/task01.md](task01.md) / [项目 AGENTS.md](../../../../../../AGENTS.md) | 104 / 70 |
| [source/feedback-2026-12-01.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/source/feedback-2026-12-01.md) / [brief.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/brief.md) | 36 / 27 |
| [audit.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/audit.md) / [decisions.md](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/decisions.md) | 138 / 112 |
| [t24r/report01.md](../t24r/report01.md) | 236 |
| [dev-spec/SKILL.md](../../../../../skills/dev-spec/SKILL.md) / [dev-plan/SKILL.md](../../../../../skills/dev-plan/SKILL.md) | 67 / 99 |
| [check-evidence.mjs](../../../../../skills/dev-verify/scripts/check-evidence.mjs) / [前端指南](../../../../../skills/zh-modern-web-guidance/SKILL.md) | 53 / 87 |
| [旧 Change 的 spec.md](../../../../dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/spec.md) / [plan.md](../../../../dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/plan.md) / [U01 格式参照](../../../../dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U01-shared-layout.md) | 107 / 34 / 22 |

## 未运行的验证

本票为文档派发，业务单测、E2E、构建、打包和界面实测均未运行。原型写入归 t24t，浏览器走查与指纹登记归 Lead，用户对版本的确认仍待 P00 留证。Windows/macOS、真实 SSH 主机与密钥、真实远端 hc 机器分别在 P06 留给用户自测。[P00 走查](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P00-prototype-confirmation.md) · [P06 实机自测清单](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P06-linux-candidate-acceptance.md)

### Modern Web Guidance

我执行了 search / retrieve，核对选择框、原生对话框、时区、工具栏、菜单、视口定位和内容优先布局，并将原生回退、回焦及相关量测写入规格。本票交付文档，渲染效果留待后续实测。

## Lead 验收

- 结论：通过（2026-12-01）。Lead 已全文复核 `spec.md`、`plan.md` 及抽检 `tasks/P00`、`P04`、`P06` 与 `evidences/P00`，确认严格落实两轮 `dev-grill` 全部决定 `D01`–`D13`，边缘场景（时区切换边界 `T`、DST gap/fold、同机最长祖先/cwd 归组、外部终端身份代次校验与单租约、SSH 抽屉列表高度 ≥75% 与五处相邻面板）定义精准可测；`checkEvidence` 返回 `{"count":7,"problems":[]}`；业务文件与旧 Change 零改动。
- 后续动作：回收 `t24s`，等待 `t24t` 交付 `prototype/` 后由 Lead 统一执行 Playwright 离线浏览器实测、SHA-256 指纹登记与 `prototype-review.md` 撰写。
