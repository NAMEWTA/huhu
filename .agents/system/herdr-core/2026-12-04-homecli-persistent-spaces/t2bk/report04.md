# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report04.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/02-project-worktrees.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/03-checkout-launch.md
- 执行结果 — done

## 成果与运行指针

分支 hc/core，提交 7b0d186e2b2757ecd6a3925d5fd188d6258a8908（fix(homecli): 保留普通目录并显示所选工作树）。工作区干净。Lead 的基线为 c74a7ebc，运行结果为 13 通过、4 失败。本次修复建立在 5ad5a672 的 hc03 启动表单上。

### 根因与改动

1. **普通目录保存。** hc02 的登记流程直接调用 Git 项目身份查询。真实 Git 对普通目录给出的非仓库结果原先可回退。远端历史夹具当时把 Git 调用落到会话片段的通用分支，返回退出码 0 和一段历史数据，触发严格的两条绝对路径校验。project-worktrees.ts 现在先以 rev-parse --is-inside-work-tree 探测普通目录，确认是工作树才查询根和公共目录并列举检出。只有明确的非仓库结果才走普通目录路径。target-workspaces.ts 识别 Core 证明目标目录存在但 Git 可执行文件缺失时的 spawn_failed。hc-history-core.ts 明确返回形同真实 Git 的非仓库结果。新定向测试核对本机和远端保存的规范目录与命令清单，远端还验证重复打开、读取文件和启动默认 Shell。历史 E2E 检查普通目录的菜单没有「新建 Git 工作树」。
2. **所选检出标题。** 三个 hc02 失败的共同原因是 HomecliModule 的标题一直读取已保存的 Space 根。v5 的 spaceChildren 选择检出，spaceView 保留项目名并用 selectedCheckout 更新路径和分支。标题现在使用当前 Space 所选检出的根与分支，分离 HEAD 显示短提交。项目名使用独立的 h2，机器和路径在原有第二行，Space 操作菜单继续使用项目根。原失败日志中的 Appbox 等来自 textContent 拼接，页面快照和 CSS 证实两部分原本属于独立节点与两行。改后的 jsdom 测试确认项目标题、机器和所选检出的路径、分支及菜单的可访问名称。桌面断言分别定位标题和元数据。[v5 的工作树行和标题](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L51) · [v5 的当前 Space 视图](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L132)
3. **启动表单的 E2E 定位。** 四个指定 spec 的相关场景改用「新建会话」、程序单选、「启动选项」及「启动会话」。UX10 保留模型搜索、推理与 Fast 联动、键盘收起与焦点恢复、窄窗范围和实际 argv 断言。Linux 环境用例在打开环境预览前展开「启动选项」。[v5 的启动表单](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/actions.js#L89)

已执行 Modern Web Guidance 的 search/retrieve，复用原生标题分级、已有原生模态和表单控件，E2E 按可访问名称定位。本机 Electron 44.9.1 捆绑 Chromium 152.0.7977.167。

### 改动文件

- plugins/homecli/src/engine/project-worktrees.ts、target-workspaces.ts
- plugins/homecli/src/ui/HomecliModule.tsx、workbench-tools.css
- plugins/homecli/test/fixtures/hc-history-core.ts
- plugins/homecli/test/project-worktrees.test.ts、target-workspaces.test.ts、workbench-motion.test.tsx
- tests/e2e/agents/homecli-machines.spec.ts、linux-environment.spec.ts
- tests/e2e/workflows/acceptance.spec.ts、workbench-baseline.spec.ts、ux-matrix.spec.ts

### 已运行验证

三条新回归先失败后通过。修前两条普通目录检查观察到查询 Git 项目身份，标题检查观察到选择关联检出后仍显示主树路径。Lead 原始 E2E 日志和页面快照在 /home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-02/。本次红灯、绿灯和指南附件在 /home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task04/。

    flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/<文件>
    flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/plugin-homecli exec tsc --noEmit -p .

| 定向单测 | 通过 | 跳过 |
| --- | ---: | ---: |
| project-worktrees.test.ts | 2 | 0 |
| target-workspaces.test.ts | 16 | 0 |
| workbench-motion.test.tsx | 11 | 0 |
| tool-exposure.test.ts | 13 | 0 |
| hc-machines.test.ts | 5 | 1 |
| 合计 | 47 | 1 |

Home CLI 单包类型检查、改动文件的 oxfmt 和 oxlint、git diff --check 通过。HC 真实二进制条件用例跳过，jsdom 仍报告既有的 search 元素提示。验证进程已退出。

### 未运行验证与 Lead 重跑清单

桌面 E2E、真实运行环境的标题和视觉对照由 Lead 验收。构建、打包、全仓类型检查、全仓 lint、knip 及视觉截图未运行。

tests/e2e/agents/homecli-machines.spec.ts 重跑以下用例。可用标题前缀 hc02、hc03 筛选对应批次。

- homecli 同名远端历史分别预览和固定，恢复时在所选主机启动
- hc02 同机独立项目保留同名检出，添加关联目录定位原 Space
- hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space
- hc02 本机关联工作树添加后只保存主 Space，分离 HEAD 可直接打开文件
- hc03 A2 主树 Shell 与关联检出 Agent 在原 Space 分别落位
- hc03 A7 超时与布局冲突核对原终端，切回 Space 和重新落位不重复启动
- hc03 A8 本机模板回到发起 Space，取消受保护环境保持 HC 清单
- homecli Codex 启动菜单在 1280 和 1440 宽度保留完整顶栏和原生单选控件

启动表单定位同步涉及以下用例。

- tests/e2e/workflows/acceptance.spec.ts · ACC-AG-11 本机没有任何受支持 CLI：新建会话默认选中 Shell，未安装的智能体不可启动。
- tests/e2e/workflows/acceptance.spec.ts · homecli 新建会话：选择智能体及模型、附加提示词后启动，参数带上所选项与完全访问参数（假 Claude 记录 argv）。
- tests/e2e/workflows/acceptance.spec.ts · homecli 智能体设置页：列出检测状态，设置默认模型并持久化到 agents.json，命令行预览实时刷新；刷新检测；重启 Core 需确认；菜单里的“智能体设置…”可达。
- tests/e2e/workflows/workbench-baseline.spec.ts · UX10 按需启动器支持模型搜索、键盘返回和窄窗启动。
- tests/e2e/workflows/ux-matrix.spec.ts · U09 W1 homecli 工作台各矩阵项。
- tests/e2e/agents/linux-environment.spec.ts · Linux 普通 Agent 环境可编辑并在保护服务缺席时进入真实 Core。
- tests/e2e/agents/linux-environment.spec.ts · Linux 受保护 Agent 在 Safe 三态使用真实 PTY、键盘和 resize，并回收后代。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `7b0d186e` 上运行 `homecli-machines.spec.ts` 17 通过、3 失败；启动表单同步的 acceptance 三项与 UX10 通过（U09 与 linux-environment 在定向运行中因环境开关跳过，留最终候选）。失败：:571 Codex 启动菜单在附加提示词可见时按 Esc，「新建会话」对话框未关闭；:823 hc02 选中空检出后 `homecli-module` 内有两个「启动第一个会话」按钮；:890 hc02 在 :958 用 `/srv/review` 比对夹具的真实临时路径。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-04/e2e.log) · [启动表单同步](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-04b/summary.txt)。转 task05。
