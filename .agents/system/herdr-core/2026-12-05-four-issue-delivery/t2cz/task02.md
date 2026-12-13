# #27 02 分类稳定配色与原子树契约

终端 t2cz，Lead t2cw。工作目录 /home/wta/projects/huhu，共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery。核对 [topic](../topic.md)、[manifest](../manifest.tsv) 与 [前票证据](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/evidences/01-subtree-scope.md)。接手 d9a01b768d39900a8d3eec41c52163010830e805。读取 [02 原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/tasks/02-folder-color-allocation.md) 以及 spec、plan、decisions、design；实施票列出的完整读写契约与所有调用点。你现在独占本票的分类引擎文件、TaskFolderEditor.tsx / TasksNav.tsx 中旧设色输入的删除与色号契约调用替换、Tasks engine/index.ts 分类能力段，完成后用 SHA 移交后续。请按 AGENTS 执行适用的前端 search/retrieve。此项是 02 规定的必要契约接线，树与卡片布局、色板体验及详情交互留待原型确认后由 03–05 实施。

重点核实同域新文件、源文件及旧用户项目数据保全、冲突/失败不耗色号、复制/删除及恢复、旧索引孤儿任务原值、损坏新格式报错、读写与 rescan 刷新。及时更新 01 的分类记录夹具，复用同一 engine快照。仅更动按接口切换实际受影响的代码和测试。共享工作区不操作 Git 索引，不新建 worktree，不派发 agent。只用 /home/wta/projects/huhu/temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <单个测试路径> 逐文件验证。E2E 只写，类型检查、构建、截图及全量均由 Lead 安排。

交回全部变更路径、契约样本、命令/日志、未运行验证和 03/#24 04 可接手位置。回执 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report02.md 完整原子发布，回告 t2cw。
