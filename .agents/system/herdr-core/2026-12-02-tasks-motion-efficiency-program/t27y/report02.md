# Stage 1 E2E 返工 · t27y

- 任务 — `t27y/task02.md`，前序为 `task01.md` 和 `report01.md`。
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`，HEAD `214c808b9e87ead2aeceba67417a7b069af11243`。
- 执行结果 — `done`。E05 已更新，真实桌面复验待 Lead。

| 用例 | 分类 | 根因与修订 | 验证 |
| --- | --- | --- | --- |
| E05 档案附件 | A | 复验通过了前序修订的图片返回、缩略图回焦及首次档案标签切换。新失败在旧第 366 行，来源笔记写入真实相对路径并关闭后，档案标签仍在 DOM 里但不可见。`plugins/notes/src/ui/tabs/docTabs.ts:73` 和第 93 行按原有规则选择相邻标签，来源笔记位于末尾，左邻是仍开着的 `图像.png`。图片详情重新挂载时默认为 `detail`（`plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:75`），新版全幅详情按 `plugins/notes/src/ui/viewers/viewers.css:23` 隐藏整条文档标签栏。用例现在核对图片预览和返回焦点后，通过可见关闭按钮关闭图片标签并确认移除。来源笔记仍真实落盘并关闭，随后确认「张三」已选中，继续校验反链、双链及最终 HTML 内容。改动仅在 `tests/e2e/workflows/archives-tabs.spec.ts:340` 和第 371 行。 | `plugins/notes/test/doc-tabs.test.ts` 11/11，覆盖活动标签关闭时优先右邻、否则左邻。格式和差异检查通过。 |

复验依据为 [rerun1 日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/e2e.log:75)。指定的 `test-results/` 当前仅有 `.last-run.json`，未找到本轮 E05 的 `error-context.md`、截图或 trace。本次根据复验日志的调用位置、用例中的标签顺序和现行实现定位，另核对了 [上一候选的失败上下文](</home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/tr-e2e/workflows-archives-tabs-E05-档案附件使用统一查看器，笔记-引用与档案反链使用真实相对路径/error-context.md>) 和同目录 trace。该旧附件对应首次档案标签切换。

## 需 Lead 运行的 E2E

```sh
pnpm e2e tests/e2e/workflows/archives-tabs.spec.ts -g 'E05 档案附件使用统一查看器，笔记 @ 引用与档案反链使用真实相对路径'
```

## 验证与限制

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/notes/test/doc-tabs.test.ts` 通过。
- `pnpm exec oxfmt --check tests/e2e/workflows/archives-tabs.spec.ts` 与该文件的 `git diff --check` 通过。
- E05 的真实桌面运行待 Lead。未跑 E2E、构建、lint 或类型检查。


## Lead 验收

- 2026-12-03 Lead 在 `/home/wta/projects/huhu-program-work` 构建后串行复验（rerun1 36 项 30 通过；rerun2 余下 6 项全部通过，日志 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/e2e.log`、`/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/e2e2.log`）。task01、task02 均验收通过，manifest 标 done，终端回收。改动由 Lead 统一提交，进入下一次阶段一候选全量运行。
