# 界面修复实施计划

目标：审计表中的每个问题在 Windows 安装包上按[规格 §1](spec.md#1-验收的公共条件)复验通过，#19、#20 复用同一套共享原语。目前已完成规格与出票，产品改动尚未开始。全部修改直接替换旧实现，不留兼容代码。[规格](spec.md) · [审计](audit.md) · [决定](decisions.md)

由[批次调度](../feature_2026-11-30-program-workbench-wave/program.md)统一派发、分配共享文件并组织同一候选的验收。界面采用用户确认的[原型 4f8bf797](prototype-review.md)。[复刻源码与绝对路径](../feature_2026-11-30-program-workbench-wave/sources.md#工作台界面)列出可直接读取的本机文件及对应上游固定提交。

| 实施票 | 直接前置 | 交付 |
| --- | --- | --- |
| [U00 基线、参考冻结与原型确认](tasks/U00-baseline-prototype.md) | 无 | Windows 实测基线、参考项目同状态截图、用户确认的原型版本 |
| [U01 共享页面骨架、卡片、表单对话框与数据表](tasks/U01-shared-layout.md) | U00 共享原型已确认，可开工 | `packages/ui` 原语与防回退 lint |
| [U02 统一日期组件](tasks/U02-date-time.md) | U00 日期原型已确认，可开工 | React Aria 日期组件族，替换 6 个文件中的 9 处共享组件调用与 15 处原生输入 |
| [U03 知识库](tasks/U03-knowledge.md) | U00 本页已确认，U01 的共享骨架 | 系统回收站、顶部属性、YAML 标签、侧栏精简 |
| [U04 任务](tasks/U04-tasks.md) | U01、U02 | 勾选式紧凑列表、一屏新建对话框 |
| [U05 账本](tasks/U05-ledger.md) | U01、U02 | HomiBook 结构的 9 个页面 |
| [U06 邮件](tasks/U06-mail.md) | U00 本页已确认，U01 的共享骨架 | one-mail 三栏工作区 |
| [U07 自动化与提醒表单](tasks/U07-automations.md) | U01、U02 | 三区表单与摘要 |
| [U08 扩展与网关](tasks/U08-extensions-gateway.md) | U01。组保存联调等 #18 M3，SSH 面板等 #20 08 | 扩展卡片、可筛选可开关的能力目录 |
| [U09 Windows 同一候选验收](tasks/U09-windows-candidate.md) | U03–U08，U00 原版 Windows 与参考画面 | 平台与缩放矩阵、总 `evidence.md` |

## 先后与并行

U00 的设计产物已确认，U01 与 U02 可分别开工。U00 的原版 Windows 复现与参考同屏取证由 Lead 排队补齐，U09 签收时必须可读。U01 维护公共骨架与标签栏，U02 维护日期原语及其调用点。U04 负责 TaskEditor 和列表，U07 负责任务提醒与定时表单；U02 先替换其中日期调用，再交对应模块票整合。U03 负责 Notes、Tasks、Inbox 共用删除通道。U08 负责目录与面板插槽，SSH 授权组件由 #20 08 提供。

## 与其他 Change 的关系

- **#19 homecli**：07 原型和 08–09 实现使用 U01、U02 的原语。截图 12、13 的问题由 #19 处理。[#19 规格 §4](../feature_2026-11-30-issue-19-homecli/spec.md#4-herdr-app-交互对照与验收)
- **#20 SSH**：03 原型使用同一套原语，截图 14 的信息架构问题由 #20 处理。[#20 信息架构表](../feature_2026-11-30-issue-20-ssh-workbench/decisions.md#2026-11-30-用户截图反馈信息架构)
- **#18 记忆**：回收站删除与标签来源已写入其对接决定。M4、M9a 接入对应原语，M8 的系统还原及 M11 的属性、标签联验使用 U03。[#18 对接决定](../feature_2026-11-29-issue-18-knowledge-memory/decisions.md#2026-11-30-与-homecli界面修复的对接)

U01 的标签栏由 #19 08 和 #20 05 分别接入。只有实际使用日期组件的表单和筛选需要 U02，底层协议工作可先行。

## 验证责任

实施者每次只运行一个受影响的单测文件，E2E 只写不跑。Lead 串行运行受影响的 E2E、视觉对照与安装包构建。截图和录像放在 `temp/dev/2026-11-30-workbench-ux-repair/`。最终验收在同一候选版本上集中进行，结果写入各票的同名报告，最后汇总为根目录 `evidence.md`。[项目验证规则](../../../../../../../AGENTS.md)
