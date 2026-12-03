# 三项 Linux 实机采集修正回执

- 执行人 Herdr Core `t27q`，对应 [task03.md](task03.md)。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `940b4fa8`。唯一改动是实机采集 spec，交 Lead 统一提交。
- 执行结果 `done`。脚本已修正并通过静态检查，实机截图待重采。

## 三项修正

| 状态 | 已有证据与采集条件 |
| --- | --- |
| `tasks-completed` | 诊断图已显示「已完成」和「归档访谈素材」。可读日志只保留了失败摘要。改为用真实完成写入的任务 ID 查找当前页面中的一行，核对状态按钮为 `completed`、标题匹配且在视口内。 [采集入口](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:237) |
| `motion-15-inbox-split` | 诊断图已有左侧列表和右侧海岸笔记。生产 `MasterDetailPane` 用 `data-layout="split"` 表示分栏，并只为窄屏 `stack` 输出 `data-detail`。宽屏版本点击海岸笔记后核对同一行和详情标题同时可见。窄屏版本继续等待 `data-detail="open"`。 [采集入口](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:370) |
| `motion-14-sort` | 诊断图在首页的宽屏编辑网格。生产宽屏方向键移动网格位置，单列布局才提供原型对应的列表顺序和排序手柄。实机画布保持 1280×800，首页模块限宽 620px 进入生产单列分支。从首项手柄按下方向键，核对原首项和第二项交换真实 DOM 顺序、没有拾起中的卡片、保存按钮已启用。截图停在待保存的草稿，与原型点击下移后的终态对应。原型使用示例卡片，实机使用默认看板卡片。 [采集入口](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:522) |

三处均有生产可达状态。原型脚本及 Lead 已调整的 `site` 选择器沿用现有版本。 [来源日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app-run.log) · [诊断图目录](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app/)

## 验证与重采

`node --check`、共享 `verify.lock` 下的定向 `tsc --noEmit` 和文件的 `git diff --check` 均通过。按 task03 约定，未运行 Electron E2E、构建、lint、knip 或新截图采集。

Lead 可在工作树只重采这三项，再按同一清单重新拼图。

```bash
HUHU_SHOTS_DIR=/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app pnpm e2e tests/e2e/visual-stage1.spec.ts -g '^(tasks-completed|motion-15-inbox-split|motion-14-sort)$'
node /home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pair.mjs
```

## Lead 验收
