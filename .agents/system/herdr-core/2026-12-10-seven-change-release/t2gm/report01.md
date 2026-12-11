# t2gm 截图源码交付

提交 `523dd443a54bde08b6f52f4d24e5af639ec36cbf`，分支 `batch/seven-recovery-visual`，父提交 `4e6153dd268027364d657ed00d1417dc76b7711e`。只改动下表三份 spec。

## 23 个旧失败场景的去向

已核对主检出 `temp/dev/2026-12-10-seven-release/targeted-08836acc16b5d003582c425ac2e166ccd0e429ad/repaired.log`、对应的 `repaired/results`，以及 `targeted-4e6153dd268027364d657ed00d1417dc76b7711e/repaired.log`、`repaired/results` 和截图目录。Lead 在父提交的实跑覆盖 23 项，13 通过、10 失败。下表列出本提交需复跑的 11 项，含 10 个父提交失败及 1 个画布尺寸修正。

| 测试文件 | 精确用例名 | 失败原因与本次处理 |
| --- | --- | --- |
| tests/e2e/visual-audit.spec.ts | s20-upload-conflict、s20-transfers | 两处同名传输中心按钮使点击有歧义。由 SSH 模块底部入口打开，再在该对话框内核对 README.md 的等待记录。分别保留同名文件冲突框和选择保留原文件后的取消记录。 |
| tests/e2e/visual-audit.spec.ts | k18-skills | 表单按钮现名「提交草案」。先登记真实样例笔记的证据权限，再从经验提交，等表单关闭，并核对审核详情中的「发布复核」标题。 |
| tests/e2e/visual-audit.spec.ts | v001-homecli-saved | 远端目录登记新增 Git 工作树探测，原 HC 夹具只应答平台和目录请求。为 ubuntu26 指定目录的登记探测提供普通目录的 Git 返回值，保留界面保存操作，同时核对该机的行、已持久化的机器 ID 和根路径。 |
| tests/e2e/visual-stage1.spec.ts | tasks-rails | 点击目录后焦点仍在目录行，生产样式按 focus-within 显示操作按钮。点当前列表页签后移开鼠标，继续断言目录按钮隐藏与两条依赖轨道。 |
| tests/e2e/visual-stage1.spec.ts | tasks-graph、tasks-graph-narrow | 文件夹关系图包含该目录的已完成任务。核对四个样例任务标题、两个依赖边、无箭头及横向／纵向布局。 |
| tests/e2e/visual-stage1.spec.ts | motion-06-drawer-dark、motion-08-search | Claude 深色导航选中背景及前景、浅色搜索选中背景及边框已由共用内容控件定义。保留当前页、搜索选中及活动后代断言，并校验首条结果为夹具笔记和其文件名。 |
| tests/e2e/visual-stage1.spec.ts | motion-ssh-drawer | 父提交虽通过，但用了 819×800 窗口。文件抽屉按 SSH 模块宽度 ≤900px 打开，主机导航才按视口 <820px 切换。恢复原 840px 模块和 1280×800、DPR 1 画布，并在实拍前复核尺寸。保留真实回环连接、指纹信任、显式点面板、右侧原生模态、文件页签、目录及 README.md。右侧遵循本批 UX11 票。 |
| tests/e2e/visual-stage3.spec.ts | stage3-empty | 默认 Button 的最小高度为 36px。核对空 Space 的启动按钮高度与就绪后的可用性，保留标题、路径、运行时状态及居中几何检查。 |

父提交中另有 12 个场景已通过，其入口修复来自 `b807dd9d16e798b13f4ec906f0757ce6f5a15eaa`。其中 visual-audit 的 ux-automation-list、k18-enable 分别通过现行标题和字段名称。visual-stage3 的 stage3-workbench、stage3-workbench-dark、stage3-launch、stage3-terminate、stage3-close-all、stage3-parked、stage3-files、stage3-files-dark、stage3-machines、stage3-hc-check 均已越过原先共同失败的文件面板标题断言，完成各自场景。

## 已检查

本提交通过 `git diff --check`、`git show --check`。提交后工作检出干净。已按 Modern Web Guidance 检索并读取对话框及可访问性指南，以具名原生对话框和可访问名称定位界面。此次未生成或签收截图。

## 未运行的验证

本提交尚未运行定向单测、Playwright、构建、类型检查及全量套件。本票限定源码，实际 E2E 与截图由 Lead 在整合候选上执行。建议按表中三个 spec 和 11 个精确用例名串行复跑，检查各自的成功 PNG；其中 SSH 文件抽屉必须为 1280×800。父提交的 13 项通过记录不能充作本提交的实跑结果。
