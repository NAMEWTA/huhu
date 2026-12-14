# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system`
- terminal_address — `t2c6`，本机默认 Core，Lead 为 `t2br`
- task — `task04.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task04.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report04.md`
- 执行结果 — done，两例测试入口已修正并提交，待 Lead 定向复跑。

## 成果与运行指针

`t3/frame` 上提交 `b8510d25`，改动范围为 `tests/e2e/workflows/mail.spec.ts`。两例均对照了基线 `23e6baf1`、票 04 的工作台与命令契约及先前通过的候选 `1cf89f5d`。 [本轮全量日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log#L834) · [前轮候选日志](../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/runs/s3/cand/e2e.log#L867) · [Change 规格](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md)

| 序号与用例 | 根因、证据和修正 | 提交 |
| --- | --- | --- |
| #791 · 工作台命令从首页打开邮件缓存搜索并交接焦点 | **票 04 命令显示契约变更。** trace 已通过快捷键打开面板并输入查询，在精确匹配旧名称「搜索已缓存邮件 命令」时超时。基线的内置命令项有文字 `hint: "命令"`。`7b987308` 按规格改用图标和选中项快捷键，两者为无障碍树中的装饰，命令选项的可访问名称现在是「搜索已缓存邮件」。邮件命令注册、调度及搜索对话框在基线与候选之间内容相同。测试在「搜索结果」列表内按新名称精确定位，保留从首页进入、对话框可见和焦点落到组合框的断言。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-mail-工作台命令从首页打开邮件缓存搜索并交接焦点/trace.zip) | `b8510d25` |
| #794 · 窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消 | **D3 窄屏导航契约变更。** 390px 浏览器已加入本机 Web 工作台，失败快照显示「工作台导航」，trace 停在旧功能图标栏的「邮件」入口。基线即使很窄仍渲染该入口，候选在低于 820 CSS px 时从全窗口左侧模态抽屉选模块。测试打开抽屉并精确选择「邮件」，保留 390px 视口、9 MiB 流式上传、原草稿重开、SHA-256 字节核对和取消上传断言。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-mail-窄屏-Web-工作台流式上传-9-MiB-邮件附件，重开草稿验证哈希并可取消/trace.zip) | `b8510d25` |

改动文件的 `oxfmt --check`、`oxlint -c oxlint.json` 和 `git diff --check b8510d25^ b8510d25` 已通过。按 Modern Web Guidance 核对命令选项的可访问名称与窄屏模态触发路径。改动仅涉及测试入口，账本文件不在此次提交内。

## 未运行的验证

- `flock -n /home/wta/projects/huhu/temp/dev/verify.lock true` 退出码为 1，Lead 全量 E2E 仍在运行。此次没有产品文件变动需要定向单测，未运行单测、E2E、构建、打包、全仓检查或视觉验收。
- Lead 在验证锁释放后复跑 `pnpm e2e tests/e2e/workflows/mail.spec.ts -g '工作台命令从首页打开邮件缓存搜索并交接焦点|窄屏 Web 工作台流式上传 9 MiB 邮件附件'`，观察首例焦点和第二例上传、保留及取消的结果。

## 阻碍与接续

- #794 的原次运行停在模块入口，附件路径需通过定向复跑验收。

## Lead 验收

- 2026-12-05 Lead 收到；待全量结束后复跑。manifest 记 `done`。
