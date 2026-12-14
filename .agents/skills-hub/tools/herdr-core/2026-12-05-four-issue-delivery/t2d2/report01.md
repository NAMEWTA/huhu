# #25 04 外部包发现与安装预览的只读清单

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2d2`
- task — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d2/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d2/report01.md`
- 业务验收报告 — [04 外部安装与信任](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/04-external-install-and-trust.md) 由 Lead 更新
- 执行结果 — `done`

## 成果与运行指针

- `plugins.inspect` 和 `plugins.examples` 共用清单投影。复用 contracts 的 `desiredEnabled` 默认选择得到布尔默认值，沿用解析后的 `activation` 和 contracts 的取值约束。保留清单基础字段、权限映射、作者及示例元数据。 [能力实现](../../../../../../packages/kernel/src/capabilities/external-plugins.ts)
- 真实 Engine HTTP 回归使用临时示例目录和 ZIP，覆盖默认开、显式关、缺省关闭、按需、Vault 打开及缺省激活时机。错误类型的默认值和未知激活值返回字段错误，发现列表跳过这些包。核对读完后未创建安装目录、安装记录、本机信任或偏好文件，插件入口运行标记也未出现。 [回归测试](../../../../../../apps/engine/test/external-plugins.test.ts)
- 工作目录 `/home/wta/projects/huhu`，基线 `2528c51244b3e442256bbcab20950f226f866dcd`。两处改动留在共享检出，待 Lead 提交。`git diff --check` 对这两个文件通过。
- 修复前后均通过批次串行入口运行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one apps/engine/test/external-plugins.test.ts`。修复前 19 项通过，新增用例因检查响应缺少两个字段失败。修复后 20 项通过，退出码为 0。 [修复前日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796483523194130532.log) · [修复后日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796483573796851308.log)

## 阻碍与接续

无阻碍。未运行全量单测、E2E、视觉验收、构建、打包、全仓类型检查、lint 或 knip。本次交回 04 的只读预览切片，安装事务与信任按原票继续。本任务的两轮测试均已退出。

## Lead 验收

已核对实际 Engine 的两个读入口、前后 19+1 与 20/20 的测试记录。两个返回均按已解析的作者清单投影。实现提交 `ed71590151db39407099682affb511ebaf8ec426`。安装/信任事务和 06 的界面仍按原票接续。
