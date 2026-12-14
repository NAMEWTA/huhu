# 02 在 Vault 内稳定分配分类颜色

**规格与来源**　T08、T09。使用 [T1–T6 共同样例](../spec.md)、[Issue 原文](../source/issue-27.md) 及[决策记录](../decisions.md)。

**直接依赖**　无。可与 01 分开准备；写入契约只由本票维护。

**交付与验收**　将手填色替换成稳定色号，树记录持久化游标。更新创建/更新/复制、所有类型消费者与契约夹具，保留图标。一次原子写入，拒绝过期树版本，同父重名或写失败不消耗色号。切换到同域新文件，忽略旧索引、不改任务本体；保留删除事务、恢复与复制后的游标。用只有旧索引及任务文件的 Vault 验证读取、根计数、重建与显式归类，验证损坏的新文件不会被覆盖。验证九次创建、重新打开、复制、改名、移动、并发和回滚。先提交可通过类型检查且无旧格式读取的新契约；本票先在 TaskFolderEditor.tsx、TasksNav.tsx 删除旧色输入并切换色号读取，以同一可构建提交交给 03。首次写 plugins/tasks/src/engine/index.ts 中的分类创建/更新描述符也由本票负责，登记 SHA 后交 #24 04 添加其动作注册。界面色板渲染由 04 接管。

**主要写入范围**　packages/contracts/src/task-folder.ts、plugins/tasks/src/engine/folders.ts、engine/task-batch.ts、engine/task-deletion.ts、engine/service.ts 和受契约更名影响的调用点。跨票写同一文件时使用[批次交接顺序](../../process_2026-12-05-program-issues-21-24-25/program.md)。

**验证入口**　[service.test.ts](../../../../../../../../plugins/tasks/test/service.test.ts) · [task-folder-copy.test.ts](../../../../../../../../plugins/tasks/test/task-folder-copy.test.ts)。实施者每次只运行一份受影响单测，补写对应验收用例。E2E 与截图由 Lead 统一执行。 [原型路线与确认范围](../prototype-review.md)
