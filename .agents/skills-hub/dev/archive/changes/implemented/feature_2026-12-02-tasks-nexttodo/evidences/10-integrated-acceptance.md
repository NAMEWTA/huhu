# 10　对照原件验收同一候选的完整闭环的验收报告

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa` 在 Linux x64 上完成全量套件、包内验收与视觉对照。随后的 `9eb5a629480a9f09b3203460e3994b462450a484` 只把看板验收脚本的用例数改为 2，产品代码与候选 7 相同，记为阶段一基线（批次 X3）。Windows 与 macOS 按用户 2026-12-03 的验证范围未运行，发布仍由 CI 产出三平台包。

[实施票与判据](../tasks/10-integrated-acceptance.md) · [行为规格](../spec.md) · [原型走查](../prototype-review.md) · [批次计划](../../process_2026-12-02-tasks-motion-efficiency-program/program.md)

## 同一任务 ID 贯通各入口

「CLI 创建到派发回执与人工完成」在一个干净 Vault 中，用 CLI 创建任务，然后依次核对：任务行和详情显示「外部 CLI」；MCP `tasks_read` 返回同一 ID、分类与来源；Inbox 收件转为同一分类下的任务并保留来源；工作台添加前置后，后续任务在前置完成前不进入「接下来」；自动化预览只在前置完成后列入该任务；提醒中心保存提醒，并在完成与派发回执后按同一 ID 读回。用例在候选 7 的全量 E2E 中通过（22.6 s）。[用例](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts#L1989) · [E2E 日志第 854 行](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/e2e.log)

安装包路径另由 `accept-tasks`「T7.2 候选安装包：后台到期、原生问题同会话继续、一次结果与人工完成」通过。重试、断线、只读与依赖重开分别由「完成与重开独立于 Agent 回执」「前置解锁、有效截止与循环拒绝」「复制分类、批量串联和删除恢复」及 W8.1/W8.2 包内用例覆盖，均在本候选通过。

## 套件结果

| 检查 | 结果 |
| --- | --- |
| 安装、原生构建、证据结构、Knip、格式、版本、vendor 目录 | 全部 rc=0 |
| 逐包类型检查、lint | rc=0 |
| Vitest（≤3 worker） | 337 文件 / 3,562 通过，33 跳过，0 失败 |
| vendor 套件 | 526 文件通过 |
| Playwright（1 worker） | 671 通过，397 跳过（门控用例），0 失败，用时 1.4 h |
| 打包与冒烟 | AppImage、deb、Linux 冒烟与 CLI 冒烟通过 |
| 15 项包内验收 | 13 项一次通过。`dashboard` 两个用例均通过，只因脚本按 1 个用例计数而退出 126，`9eb5a629` 改为 2。`native` 有 1 次「使用启动环境…」菜单 30 s 超时，同一安装包随后连续 3 次 2/2 通过，记为一次性波动 |

[阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt) · [单测日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/unit.log) · [E2E 日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/e2e.log) · [native 三次复跑](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/r21/summary.txt)

## Linux 视觉对照

41 个状态覆盖接下来、链式展开、轨道、关系图（宽／窄）、已完成、月历、提醒、详情（宽、窄暗、1024 长标题）、新建（个人／Agent）、批量、复制、派发与空分类。候选 7 实机截图与第四轮最大相差 0.17% 像素。第四轮唯一的真实缺陷（窄版快速添加目标截断）已修复，其余差异均已按规格认可或夹具状态判定。[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md) · [拼图目录](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/pairs)

## 未覆盖

以下项缺少直接自动化或真实设备证据，不计为通过：nx01 旧枚举消费面的完整断言；nx02 自定义色与图标样本、分类树拖动连续帧；nx04 物理触摸滑动与撤销；nx06 逐落盘切点崩溃矩阵；nx07 真实远端机器的首发、受理与回执；nx08 提醒的完成或删除后复查、重开与递送完整矩阵。[缺口清单](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#缺少直接自动化覆盖的复验项)
