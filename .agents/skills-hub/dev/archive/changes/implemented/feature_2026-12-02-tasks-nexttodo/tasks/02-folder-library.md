# 02　用一棵多级分类树收纳任务

建空夹和子夹，指定分类建任务、改名、移动，在相同任务 ID 上看到新的多级路径。直接删除 project。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S2、S4 的分类路径、S7。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | 无票据前置。 |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 左树、分类菜单、路径标签与外观面板。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

拥有 folderId、树及同级顺序、任务归属和移动权限、路径投影。与 01 对齐唯一的新文件版本。分类整理不移动物理任务文件。模板及批量操作由 06 接手。

### 可观察验收

1. 创建不同父级的同名夹，改名与跨级移动后树、面包屑、路径标签和父子计数都正确。
2. 同父重名、移入后代及只读写入均被拒。两个窗口并发把 A 移入 B、把 B 移入 A，至多一项成功，图中没有环或孤儿。旧 `project` 输入不再接受。
3. 14 色、自定义色、40 图标及默认值可选择。拖放和菜单移动、同级排序结果一致，拖动时浮起让位（[动效](../design.md#动效)），普通标签仍可用于跨夹自动化全匹配。

### 接手位置与验证

[task.ts](../../../../../../../../packages/contracts/src/dto/task.ts) · [TaskEditor.tsx](../../../../../../../../plugins/tasks/src/ui/TaskEditor.tsx) · [search.ts](../../../../../../../../plugins/tasks/src/shared/search.ts) · [repository.ts](../../../../../../../../packages/vault/src/semantic/repository.ts)

实施者可从 `pnpm exec vitest run plugins/tasks/test/shared.test.ts` 开始，按行为缺口补定向用例，一次只运行一个文件。Lead 的实际 E2E 入口为 [tasks-layout.spec.ts](../../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts)，场景「多级分类与任务移动」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/02-folder-library.md)。
