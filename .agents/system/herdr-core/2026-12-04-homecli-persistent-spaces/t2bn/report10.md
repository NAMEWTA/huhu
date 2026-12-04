# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report10.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

`hc/frame` 从 `4b0d8fa2` 开始整合。该提交是 task09 的 `b4ca822f` 加上 Lead 补充要求的 shell 用例撤回。最终提交为 `b12d0a1e361d3145d8ac4877b6d9269ea0663cdb`，工作区干净。[task09 更正](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report09.md:13) · [父提交证据](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task10/parents.txt) · [40 个改动文件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task10/files.txt)

| 提交 | 父提交顺序与内容 |
| --- | --- |
| `09f057bf9a15cb624ed0c3479388b2138ddbfff3` | `4b0d8fa2` → `bbba7f9f`。合入机器和会话状态、暂停时保留终端画面，以及 Space 菜单本机／远端来源判断。 |
| `c52fe080928d084447ddbb35cb6224b8cdedc88f` | `09f057bf` → `2810e9f7`。合入主区图谱、文件卡片和共享 `ReviewDiff`、Vault 差异以及历史定位的会话代次。 |
| `b12d0a1e361d3145d8ac4877b6d9269ea0663cdb` | 父提交 `c52fe080`。截图夹具定位「未提交变更」，要求图谱详情和 Vault 同步出现实际文本差异卡片及选中的「统一」页签。离线与重连夹具核对暂停、交互禁用和保留的终端画面。[夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:281) · [离线夹具](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/visual-stage3.spec.ts:459) |

### 冲突与取舍

| 合入 | 文件 | 整合结果 |
| --- | --- | --- |
| hc/core | `HomecliModule.tsx` | 在 v5 页头的 Space 菜单传入真实远端身份，保留检出标题、连接状态与「新建会话」。[实现](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:1401) |
| hc/core | `TargetWorkspaceCanvas.tsx` | 保留页头启动可用性回传和暂停终端的同代核实，两者分别使用原布局与连接验证。[实现](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx:166) |
| hc/core | `WorkbenchAgentTree.tsx` | 侧栏继续由合并后的 Space 树承接。共享会话行保留程序名称、状态和图标。[实现](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/WorkbenchAgentTree.tsx:39) |
| hc/core | `homecli-machines.spec.ts` | 用页头「新建会话」断言连接写入门控，用暂停、交互禁用和缓存输出断言离线行为。[实现](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/agents/homecli-machines.spec.ts:1393) |
| hc/views | `HomecliModule.tsx`、`WorkbenchPalette.tsx` | 「终端／文件／变更／历史」、侧栏与辅助栏可访问名称沿用 frame。图谱占据主区，原终端与辅助栏保持挂载。返回使用同一工作树及变更浏览状态，焦点回到打开图谱的按钮。[主区与返回](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/HomecliModule.tsx:340) · [辅助栏语义](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/src/ui/WorkbenchPalette.tsx:88) |
| hc/views | `workbench-motion.test.tsx` | 新页签负责进入变更与历史，提交草稿在确认框核对。原窗格跨检出、主区图谱、会话审查和历史的断言同存。[单测](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/plugins/homecli/test/workbench-motion.test.tsx:250) |
| hc/views | `homecli-workbench-tools.spec.ts` | 保留从侧栏展开对应 Space 后点击原会话的断言，接上审查树定位、Pi 历史读取与定位回执，历史通过页签触发。[侧栏与检出](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/agents/homecli-workbench-tools.spec.ts:126) · [历史读取和定位](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls/tests/e2e/agents/homecli-workbench-tools.spec.ts:274) |

可见行为按 v5，图谱及差异层级沿用确认原型。按 Modern Web Guidance 核对页签、差异视图和返回焦点约定，Electron 目标为 Chromium 152.0.7977.167。[固定原型页头和页签](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L132-L154) · [固定原型差异卡片](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js#L65-L81)

### 已运行验证

每项通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm` 单独运行。单测使用 `exec vitest run <文件>`，类型检查使用 `--filter <包名> exec tsc --noEmit -p .`。六份单测合计 64 项通过，三个单包类型检查均通过。冲突处置文件和视觉夹具通过 oxfmt、oxlint，整合差异通过 `git diff --check`。[执行脚本](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task10/verify.sh) · [退出状态](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task10/validation.tsv)

| 单测文件 | 结果 |
| --- | --- |
| `plugins/homecli/test/workbench-motion.test.tsx` | 31 通过 |
| `plugins/homecli/test/workspace-canvas.test.tsx` | 7 通过 |
| `plugins/homecli/test/tool-exposure.test.ts` | 13 通过 |
| `packages/ui/test/commit-graph.test.ts` | 4 通过 |
| `packages/ui/test/file-tree.test.tsx` | 6 通过 |
| `packages/ui/test/terminal-view.test.tsx` | 3 通过 |

单包类型检查通过的包为 `@huhu/ui`、`@huhu/plugin-homecli`、`@huhu/plugin-versioning`。

### Lead 复跑与重拍

| E2E spec | 用例 |
| --- | --- |
| `tests/e2e/agents/homecli-machines.spec.ts` | homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响<br>hc01 A1 A7 A12 同路径按机器保存，重开恢复上次选择与颜色，隐藏恢复和删除只影响配置<br>hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space<br>hc02 本机关联工作树添加后只保存主 Space，分离 HEAD 可直接打开文件<br>hc04 A15 A18 全部会话组合筛选、分组计数、原终端定位与离线状态<br>hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对<br>hc07 A14 机器管理保持当前行，展示失败原因并重试到已连接<br>hc07 A17 Space 菜单与机器管理共享指定机器的检测结果 |
| `tests/e2e/agents/homecli-terminal-canvas.spec.ts` | A6 收起接回原 Shell，中断前台后单独确认终止<br>A16 从非当前 Space 收起全部视图保留两个 Space 的原进程和当前工作位置 |
| `tests/e2e/agents/homecli-workbench-tools.spec.ts` | hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格<br>hc05 从所选工作树恢复原生历史并按新进程定位原分栏<br>hc05 Home CLI 与 Vault 同步对比来回切换，分别恢复差异文件和原终端 |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 Home CLI 目录开合、文件预览、worktree 返回和变更树切换 |
| `tests/e2e/agents/hc10-change-graph.spec.ts` | hc10 工作区图谱沿父提交审阅真实改名和二进制，返回后提交原选路径<br>hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用<br>hc10 Vault 文本冲突显示共同基线与两侧，预览不自动确认 |
| `tests/e2e/workflows/acceptance.spec.ts` | homecli：Space 可以编辑（改名）与删除（只删配置，不动目录文件） |
| `tests/e2e/workflows/task-journey.spec.ts` | W8.2/W8.3 候选安装包：跨 Space 分栏、原生会话重连、消费 ACK 重交与历史恢复 |
| `tests/e2e/visual-stage3.spec.ts` | 阶段三 23 个状态。优先核对 `stage3-changes`、`stage3-graph`、`stage3-vault`、`stage3-vault-graph`、`stage3-offline`、`stage3-reconnected`，并核对文件预览、机器与全部会话状态。 |

### 未运行的验证

未运行 E2E、截图、构建、打包、全量单测、全仓类型检查、全仓 lint 或 `pnpm knip`。Linux Electron 实机和视觉验收由 Lead 在整合候选执行。[状态清单与采集命令](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/states.md)

## 阻碍与接续

本票无阻碍。hc05 审查树、UX10 焦点与 shell 历史定位的 t2bm 后续工作由 Lead 按当前分工接续。

## Lead 验收

2026-12-04 Lead：整合头 `b12d0a1e` 经 Lead 合入 hc08 用例为 `e89fb70b`。homecli 六个 spec 47 项中 45 通过；shell/acceptance/workbench-baseline 子集 21 通过、1 失败、1 跳过。剩余失败 hc05 :93 审查树、shell :1699 历史定位归 t2bm task11，hc08 A16 :317 归 t2bk task13。23 个截图状态全部通过并完成第三轮评审。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-01/summary.txt) · [截图](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/vis-03/summary.txt)。整合通过，清单 done，接续 task11。
