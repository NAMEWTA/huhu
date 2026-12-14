# 02 把同一 Git 项目的工作树收进一个 Space · 验收报告

**整合候选验收通过（Linux），原型截图对照完成。** 实现位于 `hc/core`：`c74a7ebc`（规范 Git 公共目录识别、`WorktreeLocation`、文件标题分支图标）、`7b0d186e`、`2c2db0a5`（修复）。

## 分支定向验证（2026-12-04，Linux，Lead）

- `c74a7ebc`：4 项失败。
  - 远端普通目录保存被 Git 身份查询拒绝。属回归，`7b0d186e` 改为先用 `rev-parse --is-inside-work-tree` 判断；本机、远端各补一个定向单测。
  - 选中关联检出后，标题仍显示 Space 根。按原型 v5 `spaceView` 改为显示所选检出的路径与分支，分离 HEAD 显示短提交。
- `7b0d186e`：余 2 项。
  - 空检出同时渲染两个「启动第一个会话」。`2c2db0a5` 统一为「在此工作树启动」。
  - 用例用界面路径比对夹具的真实磁盘路径，已修正。
- `2c2db0a5`：`homecli-machines.spec.ts` 20 项全部通过，其中 hc02 三项。[摘要](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-05/summary.txt)
  - 「hc02 同机独立项目保留同名检出，添加关联目录定位原 Space」
  - 「hc02 文件标题工作树入口保留所在检出和文件，创建、取消及移除都沿用原 Space」
  - 「hc02 本机关联工作树添加后只保存主 Space，分离 HEAD 可直接打开文件」

## 整合候选验收（`1cf89f5d`，2026-12-04，Linux，Lead）

- 与 hc09 共享文件树合并后，hc02 三项与 hc05「同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格」在整合头 `92475f36` 与修复后的 `6e55a899` 上均通过。[整合运行](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/fx-d/summary.txt)
- 原型 v5 对照：`stage3-files`、`stage3-files-dark`、`stage3-parked` 分别为 P1、P1、PASS。P1 只剩窗格工具区多出既有的分栏与最大化入口、标签多出状态与关闭入口。[第八轮评审](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r8/b1.md)
- 全量候选结果见 [08 组合验收](08-integrated-acceptance.md)。

[任务与验收条件](../tasks/02-project-worktrees.md)
