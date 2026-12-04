# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task13.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task13.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report13.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md（由 Lead 写，你不改）
- 执行结果 — done

## 成果与运行指针

- 提交 `0b6afcff4b3b6ac62ecfa503bff0ecb88d47bf6d`（`test(homecli): 从空 Space 页头启动 A16 首个会话`），分支 `hc/core`，工作区干净。唯一改动在 [hc08-integrated.spec.ts](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/tests/e2e/agents/hc08-integrated.spec.ts:317)。
- Lead 在基线 `e89fb70b8ce7d09fb9e0f860d8afd8b4b0aec00f` 上运行该 spec，其他三个用例通过。A16 在旧第 317 行等待终端标签条内的「新终端」并超时，故障发生在本机首个 Shell 启动前。 [E2E 日志](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-01/e2e.log:59) · [失败上下文](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-01/test-results/test-results/agents-hc08-integrated-hc0-7f62f--Space-操作保留本机双分栏草稿与两台-HC-进程/error-context.md) · [失败 trace](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-01/test-results/test-results/agents-hc08-integrated-hc0-7f62f--Space-操作保留本机双分栏草稿与两台-HC-进程/trace.zip)
- v5 原型 `fd8aa7a87fe9d71480f00c10b0bf49c6f592b3a4deacf0af00b65ad19aa07c6a` 在 Space 页头常设「新建会话」，在已有终端视图时显示标签条，空 Space 另有「启动第一个会话」。整合版提供相同入口。修复后的用例先确认本机 Space 的空态，再从该 Space 页头打开「新建会话」。A16 继续用右分栏启动第二个 Shell，并验证取消远端编辑及收起后，本机草稿仍可逐栏提交，原布局与两台 HC 的进程身份保持。修改限于测试定位，复用现有页面交互。 [v5 原型](/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js:132) · [整合页头实现](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/plugins/homecli/src/ui/HomecliModule.tsx:1413) · [研究所载原有启动入口参考](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/renderer/src/components/tab-bar/create-entry/TabBarCreateEntry.tsx#L44-L85)

### 已运行的检查

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec playwright test tests/e2e/agents/hc08-integrated.spec.ts --list` 成功发现 4 个用例。 [发现输出](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task13/playwright-list.log)
- 持同一共享锁，使用 Node 24.22.1 运行 `pnpm exec tsc --pretty false --noEmit -p /home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task12/tsconfig.hc08.json`，定向类型检查通过。改动文件的 `oxfmt`、`oxlint -c oxlint.json` 和 `git diff --cached --check` 通过。

### Lead 待重跑的 E2E

- `tests/e2e/agents/hc08-integrated.spec.ts`「hc08 A16 取消远端同名 Space 操作保留本机双分栏草稿与两台 HC 进程」。筛选可用 `-g 'hc08 A16'`。重点核对首个 Shell 落位、第二个 Shell 分栏，以及取消操作后的草稿、布局和进程断言。

### 未运行的验证

本次未运行 E2E 用例、定向单测、截图、构建、打包、全仓类型检查和 lint、`pnpm knip`。修复后的真实终端行为待 Lead 重跑。

## 阻碍与接续

无。

## Lead 验收

2026-12-04 Lead：在 `0b6afcff` 上重跑 hc08-integrated.spec.ts：A1 A12、A3 A6 A9、A4 通过；A16 越过首个会话启动，但 `getByRole('tab', { name: '终端', exact: true })` 严格模式命中 2 个元素。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-13/)。转 task14，并附第三轮视觉。

2026-12-04 Lead：已由 task14 接续，hc08 A16 在 `ef20331c` 及之后各轮均通过。done。
