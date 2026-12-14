# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report04.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/10-shared-change-graph.md
- 执行结果 — done

## 成果与运行指针

提交 `a23a53cf1a3a1577145c642bdc900a9088298eac`，`test(e2e): 稳定 SFTP 设置与同步预览验收`。`hc/views` 工作区干净。

| 失败项 | 根因与修改 |
| --- | --- |
| hc09 SFTP | 用例在整个 SSH 设置页定位 `status`，同时匹配本机保存回执与库内查询的首次加载状态。Lead 的断言在约 10 ms 内因严格模式中断。代码中本机表单同步保存，另一个组件通过 `ssh.settings.get` 异步获取库内设置。查询成功后渲染库内表单，失败则显示读取错误。记录符合两项独立操作短暂并存。新用例在名为「本机文件视图」的表单里断言保存回执，单独等待「并发传输数」出现与加载状态消失。后续沿用现有 SSH E2E 的「连接 → 信任并连接」入口，避免后台连接自动打开标签后再等待主机概览按钮。目录内容加载后才断言隐藏项，保留空目录、权限提示与图标检查。改在 `tests/e2e/agents/hc09-shared-file-tree.spec.ts`。 |
| shell 同步冲突 | 用例的点击完成后，快照仍选中 `.agents/skills/huhu-dev/SKILL.md`，且显示该文件的差异区。共享差异组件以当前路径生成 `aria-label="差异 <路径>"`，精确名称有效。失败发生在切换选中项这一步。Pierre 虚拟列表滚动时在列表写入 `data-is-scrolling` 并禁用指针命中，原用例依赖一次点击同时完成入视口和选中。现有 trace 只有动作记录，未记录单次点击命中位置。新用例在「待推送」树中先用 End 让末行 `共享.md` 获得焦点，再使行完整进入视口并等待指针可用，点击后先验明 `aria-selected="true"`，随后在原名称的差异区验证正文含「第0行」。改在 `tests/e2e/shell.spec.ts`。 |

两项均按用例定位与时序修正。产品代码核对了文件选择、差异区域命名与设置查询的状态转换。

「共享. md」的快照来自 Pierre 中间截断的两个文字节点。安装的 `@pierre/trees` 1.0.0-beta.4 将该名拆成 `共享.` 与 `md`，中间无空白字符。两段的布局是无间距的 flex，截断标记所在列宽为 0，隐藏测量片段带 `aria-hidden` 和 `opacity: 0`。DOM 快照在两个片段之间加分隔空格，可访问名称仍是 `共享.md`。当前源码与快照证据支持保留现有样式。该结论基于 DOM 与 CSS 核对，像素外观待 Lead 实机复验。

用 Modern Web Guidance 核对了状态查询、完整可访问名称和文件名截断。桌面依赖 Electron 44.9.1 对应 Chromium 152.0.7977.167。图谱沿用确认原型 v5 与上一票复用的 Orca 源码。[原型 v5 共享界面](../../../../dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js) · [Orca 图谱固定提交源码](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/renderer/src/components/editor/git-graph/git-graph-tab.tsx)

### 已运行的验证

分别执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`，共 17 个用例通过。

| 文件 | 通过 |
| --- | ---: |
| `packages/ui/test/file-tree.test.tsx` | 5 |
| `plugins/versioning/test/workbench-motion.test.tsx` | 10 |
| `plugins/ssh/test/preferences.engine.test.ts` | 2 |

两个改动文件通过 `oxfmt`、`oxlint` 和 `git diff --check`。单测日志与 Lead 动作时间摘录位于 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task04/`。

### 需 Lead 重跑的 E2E

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 SFTP 逐目录读取，保留权限提示、空目录和原文件表图标 |
| `tests/e2e/shell.spec.ts` | 同步：配置本地远端 → 预览 → 同步；远端副本制造冲突 → 界面逐块解决并推送 |

### 未运行的验证

E2E、视觉截图、全量单测、单包与全仓类型检查、全仓 lint、构建、打包、`pnpm knip`。本轮只改两个 E2E 文件。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `a23a53cf` 上运行 hc09、hc10、workbench-tools、shell 选定用例，并加跑 `tests/e2e/ssh` 中名称含「设置／文件」的用例：38 通过、2 失败。原 hc09／hc10／shell 的 11 项全部通过。新发现两项 SSH 回归：`ssh/prototype-workbench.spec.ts:73` P05「显示隐藏文件」菜单项保持 `aria-checked="false"`；`ssh/settings.spec.ts:352` H10.2 远端目录树出现两个「根目录」`treeitem`。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-04/summary.txt)。临时 Core 已回收。转 task05。
