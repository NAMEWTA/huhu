# t27z 阶段一 E2E 返工

| 编号 | 分类 | 根因 | 改动文件 | 验证 |
| --- | --- | --- | --- | --- |
| 11（复验失败块 1） | C | `runs/rerun1/e2e.log:49` 显示本轮已通过右键菜单、置顶、选区和 Escape 回焦，随后在 `host-records.spec.ts:153` 等待名为「拖动 Beta」的按钮超时。`plugins/ssh/src/ui/HostDirectory.tsx:345` 将主机名传给 `SortableControls`，`packages/ui/src/components/SortableList.tsx:511` 给出的可访问名称是「调整Beta的位置」。这两处在主线 `662f6b8f` 和候选 `214c808b` 相同，超时发生在发送拖动输入之前。 | `tests/e2e/ssh/host-records.spec.ts:153` | 排序组件单测 17/17 通过，主机目录读写定向单测 1/1 通过，格式和差异检查通过。 |

测试改用手柄的实际名称并等待启用，先回读置顶后的 `Gamma → Alpha → Beta`，再做分步鼠标拖动。释放点位于 Alpha 行上部，使拖动行越过用于换位的中线。拖完继续回读 `Gamma → Beta → Alpha`，然后执行部分删除并核对留下的主机。

## 需 Lead 运行的 E2E

```sh
pnpm e2e tests/e2e/ssh/host-records.spec.ts -g 'A01 SSH 目录右键保留选区，手动排序与部分删除可回读' --workers=1
```

## 验证与剩余事项

- 按 `verify.lock` 串行执行 `pnpm exec vitest run packages/ui/test/sortable-list.test.tsx` 和 `pnpm exec vitest run plugins/ssh/test/directory.test.ts -t '通过 Engine HTTP 按真实主机 ID 搜索、整理和重开同一个 Vault'`。另对改动文件运行了 `oxfmt --check` 和 `git diff --check`。
- 任务指定的复验附件目录 `test-results/` 当前仅有 `.last-run.json`。归档可读的上下文和 trace 对应前一轮右键菜单失败，复验的上下文、截图和 trace 未找到。本轮归因采用复验失败块、当前测试和两版本源码。
- 本次修订的鼠标拖动、顺序回读和部分删除仍由 Lead 在 Electron 复验。E2E、构建、打包、类型检查、lint、knip 未运行。


## Lead 验收

- 2026-12-03 Lead 在 `/home/wta/projects/huhu-program-work` 构建后串行复验（rerun1 36 项 30 通过；rerun2 余下 6 项全部通过，日志 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/e2e.log`、`/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/e2e2.log`）。task01、task02 均验收通过，manifest 标 done，终端回收。改动由 Lead 统一提交，进入下一次阶段一候选全量运行。
