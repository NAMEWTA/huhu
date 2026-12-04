# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/10-shared-change-graph.md
- 执行结果 — done

## 成果与运行指针

提交 `86cc6cd799f44a11a206b743e5d4acc5c2926051`，`fix(ui): 修复文件树与同步预览验收问题`。`hc/views` 工作区干净。

| Lead 失败项 | 判断与修改 |
| --- | --- |
| hc09 笔记改名 | 断言时序问题。Pierre 先更新树路径，笔记宿主随后刷新已打开的文档写入队列，通过 `notes.rename` 在原目录完成物理改名。原记录只检查了瞬间的磁盘状态。新用例等待 `source/nested/renamed.md` 具有原内容且旧文件消失，并校验新路径的活动标签、图标和目录展开状态。磁盘实测由 Lead 重跑确认。 |
| hc09 SFTP | E2E 导航错误。`sshSetting` 查找外层「SSH 设置分类」，基线 `tests/e2e/ssh/settings.spec.ts` 已通过「设备与连接」进入内层「文件与传输」。新用例沿用该入口，等待设置保存，从「返回主机」退出设置，再进入已连接的主机。原空目录、权限提示和图标断言保留。 |
| hc10 Vault 对比 | 产品文案与预览状态有误。按确认原型 v5 显示「本地领先」「远端领先」「待推送」「待拉取」「已跳过」。同步清单可以包含受保护资源，内容读取仍受文件权限约束，自动选中此类资源时显示「受保护文件，无法预览内容」。本地和远端正文读取权限及排除规则均有回归覆盖。基线实际是 **12 个将推送**（夹具的 `outgoing.md` 加启动时写入的 11 个 `.agents/skills/` 文件），**1 个将拉取**（`incoming.md`）。数量符合当时的 Git 状态。新夹具将启动生成的 `.agents/` 文件加入夹具仓库的忽略规则，明确断言两个方向各 1 个文件，并查看两侧正文。Pierre 的中间截断把同一片段放进可见节点和测量节点，测量节点带 `aria-hidden` 且样式为 `opacity: 0`。日志的文本聚合收集了两份，快照里的树行仍有单一的可访问名称，现有证据指向测试文本聚合。 |
| ACC-AG-10 会话审查 | E2E 定位问题。快照首屏显示 29 个变更的虚拟树，挂载行尚未到 `审查.md`。`review-file` 仍由共享树在文件行设置。用例切换到「列表」，按按钮的可访问名称选择文件，检查文件标题，再按原断言核对三行差异、行号、意见预览和终端送达。 |
| shell 同步冲突 | E2E 定位问题。快照中的树行可访问名称为 `共享.md`，可见片段为 `共享. md`。原 `hasText` 匹配受截断结构影响。新用例按 `treeitem` 的完整可访问名称定位，选中后核对文件差异正文，再执行原同步与冲突断言。 |

改动文件

- `packages/ui/src/git-history/read.ts`、`packages/ui/src/components/CommitGraph.tsx` 承载受保护的文件版本状态及提示。
- `plugins/versioning/src/engine/sync.ts`、`plugins/versioning/src/ui/i18n.ts` 修复预览返回和计数文案。
- `plugins/versioning/test/sync.test.ts`、`plugins/versioning/test/workbench-motion.test.tsx` 覆盖真实 Git 中的双向保护、跳过规则、方向文案和状态展示。
- `tests/e2e/agents/hc09-shared-file-tree.spec.ts`、`tests/e2e/agents/hc10-change-graph.spec.ts`、`tests/e2e/shell.spec.ts` 修正上述五个用例。

共享图谱沿用上一票的 Orca 实现和确认原型 v5。[Orca 图谱固定提交源码](https://github.com/stablyai/orca/blob/dc9745faa8adc78519fe806936b8a83f2fe488c5/src/renderer/src/components/editor/git-graph/git-graph-tab.tsx) · [原型 v5 同步对比](../../../../dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/shared-views.js)

### 已运行的验证

每个测试文件分别执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。pnpm 命令关闭了自动依赖安装。修复前以 `-t '待同步的受保护文件可查看预览状态'` 运行同步测试，确认同一权限错误可重现。修复后结果如下。

| 文件 | 通过 |
| --- | ---: |
| `plugins/versioning/test/sync.test.ts` | 22 |
| `plugins/versioning/test/workbench-motion.test.tsx` | 10 |
| `packages/ui/test/commit-graph.test.ts` | 3 |
| `packages/editor/test/file-tree-feedback.test.tsx` | 7 |

`@huhu/ui` 与 `@huhu/plugin-versioning` 分别通过同一把锁下的 `pnpm --filter <包名> run typecheck`。九个改动文件通过 `oxfmt`、`oxlint` 和 `git diff --check`。日志位于 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task03/`，首次失败见 `protected-preview-before.log`。

### 需 Lead 重跑的 E2E

| Spec | 用例 |
| --- | --- |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 笔记沿用文件字形，改名后保留打开文件和目录位置 |
| `tests/e2e/agents/hc09-shared-file-tree.spec.ts` | A10 SFTP 逐目录读取，保留权限提示、空目录和原文件表图标 |
| `tests/e2e/agents/hc10-change-graph.spec.ts` | hc10 Vault 同步保持待推拉方向，图谱读取独立仓库，显式同步才改变引用 |
| `tests/e2e/shell.spec.ts` | homecli 变更审查（ACC-AG-10）：显示工作树差异，在行上加意见，发送后会话终端收到文本并标记已发送；非 Git 目录给出说明 |
| `tests/e2e/shell.spec.ts` | 同步：配置本地远端 → 预览 → 同步；远端副本制造冲突 → 界面逐块解决并推送 |

### 未运行的验证

E2E、全量单测、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。沿用 Lead 本轮提供的失败日志和 DOM 快照调查。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：在 `86cc6cd7` 上重跑同一组 11 项：9 通过、2 失败。:126「A10 SFTP…」等待「已保存到本机。」时 `ssh-settings` 内有两个 `role=status`（另一个为「正在读取库内设置…」）；shell :3003 同步冲突找不到 `region`「差异 共享.md」。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-03/summary.txt)。临时 Core 已由 Lead 回收。转 task04。
