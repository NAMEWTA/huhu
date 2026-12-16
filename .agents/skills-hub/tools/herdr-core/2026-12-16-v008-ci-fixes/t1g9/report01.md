# Task 01 回执 · 自动化时间与 SSH

基线 `ae4487b8f66fe8e6bdb9b00fe936742b9646987a`，终端 `t1g9`，Windows。本次只修改下列四份测试及本回执，未改产品代码，未提交。原始失败依据为任务单列出的 CI 运行 `49776432636` 和 `49776420520`。

## 根因与处理

1. `plugins/automations/test/cron-presets.test.ts`。旧断言要求为每行添加 IANA 时区后缀。核对工作台改造的 `spec.md` V3、R、P，票 01、05、15 和 `design.md` 第 61 行，区名只在全局设置及导入来源说明显示。`schedule-summary.ts` 的 `describeCron` 返回规则摘要，符合设计。13 组输入有无时区均精确比对无后缀摘要，保留纽约夏令时回拨前后的间隔检查和台北每周一、三、五 09:20 对应的三次 UTC 时刻检查。
2. `plugins/automations/test/runs-panel.test.tsx`。旧断言期待带秒、偏移的日期和缺区时的横线。`RunsPanel.tsx` 为存在的时间戳调用 `packages/ui/src/vault-time.ts` 的 `formatVaultInstant`，同年省略年份，无有效时区时返回“时间暂不可用”，与 V3、票 01/15 和设计一致。固定当前年份为 2026，同一面板内将台北切到纽约，检查同一时刻分别显示“12月1日 12:05”和“11月30日 23:05”。缺区时精确核对提示并检查本行没有换算日期或时间。
3. `plugins/ssh/test/host-sidebar.test.tsx`。票 14 后，`SshModule.tsx` 的窄屏入口用 `IconButton`，名称由 `aria-label` 提供。旧查询只找文本，导致对空值调用 `focus()`。改为优先匹配无障碍标签，否则匹配按钮文字。显式检查“主机目录”标签和抽屉打开，保留两种邻项场景下目录节点、滚动位置 180、原焦点、同组后继与搜索框回焦断言。
4. `plugins/ssh/test/public-resources.engine.test.ts`。原用例使用 Vitest 默认的 5 秒总超时。同文件其余 39 处测试声明中有 38 处显式设置 15–45 秒。工作台分屏用例改为 30 秒。工作台专用夹具省去两次外部主机授权的预览和写入，其他调用方维持原授权流程。原 `expect.poll` 默认每 50 毫秒检查一次，1 秒超时，命中后重复读取状态。改用同文件已有的 `vi.waitFor`，每阶段最多 5 秒，直接使用命中时的提示和会话 ID，减少四次列表读取。保留独立信任决策、新主机分屏前零连接、原会话不变、每台一次连接的断言。

## 分屏诊断

在原用例临时记录累计耗时，使用 `-t "workbench dynamic split"` 单独运行。首次启动引擎耗时 4,104 ms，第一台主机还未配置完成即复现 `Error: Test timed out in 5000ms.`。仅为诊断传入 `--testTimeout 30000` 后通过 1 条，筛掉 64 条。以下是该次累计毫秒数，临时观测已移除。

| 引擎启动 | 第一台配置 | 第二台配置 | start | 首次 trust / ready | changeLayout | 新主机 trust / ready | 清理前 | 清理后 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4088 | 6540 | 8855 | 8975 | 9054 / 9227 | 9292 | 9363 / 9873 | 9887 | 11966 |

夹具启动临时 Vault 和引擎，为两台回环 SSH 服务逐台配置主机。核对 `workspace-runs.ts`，启动和分屏均先持久化布局，再异步连接各自的分栏。实测配置阶段已超过原上限，分屏返回至第二台就绪为 581 ms。本次未观察到信任卡死或会话被替换，无法据此排除所有平台的偶发竞态。

## 验证中发现的同类超时

首次整文件运行耗时 745.45 秒，60 通过、1 失败、4 跳过。动态分屏已通过（6,328 ms）。同一文件中剩下唯一使用默认超时的 `an external one-time password is bound to its challenge and the authenticated route survives a revision` 在 5,167 ms 报 `Test timed out in 5000ms.`。该用例也启动引擎、配置主机并执行多次授权。单独使用 `--testTimeout 30000` 验证，原断言 8,069 ms 全部通过。因此同文件内额外为该用例设置 30 秒超时，未改断言和全局配置。随后按原命令完整重跑文件。

## 最终验证

Windows，pnpm 12.10.1，Vitest 3.2.7。每次仅一个测试文件。表中耗时为 Vitest Duration，括号为含 pnpm 启动的命令耗时，不含资源排队。

| 命令 | 通过 | 失败 | 跳过 | 耗时（秒） |
| --- | ---: | ---: | ---: | ---: |
| `pnpm exec vitest run plugins/automations/test/cron-presets.test.ts` | 15 | 0 | 0 | 1.15（2.32） |
| `pnpm exec vitest run plugins/automations/test/runs-panel.test.tsx` | 4 | 0 | 0 | 7.56（8.97） |
| `pnpm exec vitest run plugins/ssh/test/host-sidebar.test.tsx` | 6 | 0 | 0 | 7.95（9.04） |
| `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts` | 61 | 0 | 4 | 737.27（738.54） |
| **合计** | **86** | **0** | **4** | |

最终输出摘录

```text
✓ workbench dynamic split gives the new SSH host its own trust prompt  6820ms
✓ an external one-time password is bound to its challenge and the authenticated route survives a revision  8088ms
Tests  61 passed | 4 skipped (65)
```

四份测试的 `git diff --check` 通过。参照 Modern Web Guidance 核对了业务时区、图标按钮名称及抽屉焦点。

## 未运行与清理

- Windows 按原条件跳过两条 Linux 特权 SFTP 和两条 Linux 远程归档（CLI、MCP）用例。未运行 Linux/macOS CI、全量单测、E2E、构建、类型检查、lint、Knip 或截图验收。
- 验证使用 D 盘临时目录和依赖缓存。结束时仅主检出，未开额外工作树或代理，无本任务测试进程残留。D 盘可用 235 GiB，使用率 75%，NTFS 的 `df -i` 不提供 inode 统计。
- 初次复现 5 秒超时留下 `D:\Temp\huhu-ssh-resource-09OJzr`（24 个文件，共 288,381 字节）。自动审批以 `blocked by policy` 拒绝删除该临时夹具，已保留。正常结束的测试夹具已自行清理。


---
## Lead 验收决定
- 清单状态：`done`（2026-12-16）
- 核对结果：改动严格落在写入边界内（4 份测试文件），同步了自动化全局时区与 `formatVaultInstant` 断言（固定 2026 时钟防跨年漂移）、修复了 SSH 窄屏图标按钮无障碍名称定位，并精准量化并修复了 `public-resources.engine.test.ts` 中两处 5 秒默认超时，定向单测 86 通过 / 4 平台跳过 / 0 失败。
- 后续安排：回收 `t1g9` 后派发独立 Codex `medium` Diff 审查员核对全部 21 份改动，随后执行串行静态与全量验证。
