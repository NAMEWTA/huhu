# Tasks 待办复刻 · 整体验收

**已交付（Linux 验证）。** 10 票全部合入集成分支 `feat/tasks-motion-efficiency`。阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa` 通过全量套件、包内验收与 Linux 视觉对照。只改验收脚本计数的 `9eb5a629480a9f09b3203460e3994b462450a484` 是阶段一基线（批次 X3），也是阶段二效率 Change 的 A 版。Windows 与 macOS 按用户的验证范围未运行，发布仍由 CI 出三平台包。

| 票 | 报告 |
| --- | --- |
| 01 二态完成 · 02 多级分类 · 03 前置与可做清单 | [01](evidences/01-binary-completion.md) · [02](evidences/02-folder-library.md) · [03](evidences/03-task-dependencies.md) |
| 04 接下来工作区 · 05 关系图 · 06 复制与批量 | [04](evidences/04-next-workspace.md) · [05](evidences/05-relations-view.md) · [06](evidences/06-folders-and-batch.md) |
| 07 派发准入 · 08 月历与提醒 · 09 外部入口 | [07](evidences/07-dispatch-admission.md) · [08](evidences/08-calendar-reminders.md) · [09](evidences/09-external-entry.md) |
| 10 同一候选完整闭环 | [10](evidences/10-integrated-acceptance.md) |

同一任务 ID 贯通 UI、CLI、MCP、Inbox、自动化和提醒，见 10 号报告。各票仍缺设备或真实外部环境证据的项目在报告末尾逐条列出，未计为通过。

## 归档

2026-12-04 归档为 implemented，主类型 feature。理由：交付面向用户的 Tasks 待办能力；依据是阶段一候选的全量与包内验收，见上文。原路径为 `.agents/dev/changes/2026-12-02-tasks-nexttodo/`。三个阶段均已合入 `main`（阶段三为 `6178646a`）。
