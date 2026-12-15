# U06 收件

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/06-inbox.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d7/report04.md)

2026-12-14。已核对派遣、提交范围和 git show --check。064e17bb7a291d31f07b784da29533d0c2405666 的七份文件涉及收件整理、筛选、转档案与批量操作。重名和模板并发变化需要在服务端提交处复核，单靠 UI 预检仍有竞态。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## U06 服务侧提交 · 交回待验

[原票](../tasks/06-inbox.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d7/report05.md)

2026-12-14。已核对派遣、提交范围和 git show --check。14506644ed0bab9fe9279888c981c3d085fd7ada 共 12 个文件，加入目录和模板版本校验、来源与创建共同提交。建目录后进程硬退出、外部写入和目录替换等边界按回执单列。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 定向验证

原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/06-inbox/。win-inbox-actions 26/26、win-inbox-navigation 18/18、win-inbox-image-origin 5/5、win-open-capture 2/2。win-archives 指定 8 项全部通过，覆盖目录、同名文件、模板与来源被改，写入后撤权回滚。win-engine 所选 inbox/archives 1/1。首轮非 UI 单测显式设置默认 --testTimeout=30000，逐项时限仍适用。

win-service 14/15，撤销再转的替换遇到 EPERM，栈指向 UI 未合入 Windows 修复前的 VaultFiles.replaceChecked。已确认两文件在 UI 上与 c33ce1f4e 父提交完全相同后，48686e836 同步该提交的实现和测试并逐字复核，win-service-r1 默认时限 15/15。win-domain 首轮 CLI 并发两条均未成功，MCP 在 gateway.update 返回 INTERNAL，首轮两条失败均保留。

win-domain-r1 CLI 通过，MCP 两次并发调用均报 INTERNAL。临时诊断 win-domain-diagnostic、-2、-3、-4 分别 2/2、0/2、2/2、1/2。-2 证实 CLI 的 Inbox 源和 MCP 的 tool-access.json 均在 VaultFiles.replaceChecked 的 renameSync 报 EPERM。-4 同栈。诊断输出已撤。保留原读者的第二次实验补丁在 win-reader-guards/implementation.patch。win-open-reader 1/1，win-reader-guards 2/2，但 win-domain-reader-1 到 -4 各为 1/2、1/2、2/2、2/2。暂停此处改动，等待顾问给出下一步区分依据。前两轮的笔记失败只有外部结果，尚不能确认同栈。

## 文件替换顾问 · 交回待验

[原票](../tasks/06-inbox.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d7/report07.md)

2026-12-14。已核对只读顾问回执，顾问未改代码。优先查新建文件第一次替换，待补原生错误阶段和对照实验。 U06 尚未签收。

## Windows 文件发布复核

按顾问建议分开测试。win-mcp-native 和 -2 在源、目标可打开后仍记录原生改名错误 5。win-create-ab 首次替换两组各 14 次未失败。win-create-sync 异步延迟替换中，硬链接创建组 36 次有 1 次 EPERM。win-link-rename 三组各 48 次均未失败。win-mcp-paired 引擎对照中硬链接组成功 4/5，独占改名组 5/5。未能把偶发失败归因于某个外部进程。保留对照原件和诊断补丁，移除实验实现及日志探针。

be9de2e60 在 Windows 新建时优先复用 renameNoReplace，保留替换时的版本核对及退避。win-move-domain-1 至 -3 各 2/2，win-move-service 15/15。win-move 48/49 暴露大小写改名后以旧拼法写入会还原文件名，realpath.txt 对照普通解析及 Windows 原生返回值。用磁盘实际拼法复核和替换后 win-move-case 49/49、win-case-domain 2/2、win-case-service 15/15。Wiki f5d5b6ce4 同步对应三文件。待整合版复查和 E2E。

2026-12-14。主线 27415998a 加本轮修改，原件 tasks/06-inbox/win-partial 17/17，prepared 和 needs_attention 重开仍按原操作核对，完成回滚后才允许重新创建。 真实交互与整仓验收待执行。

### Windows P7 操作复核

b846a126e 构建，win-p7-knowledge。U06 首轮 4/5。已整理、已归档、批量还原、任务成功回执丢失后的核对返回、转笔记和转档案（取消、重名拒绝、原文件不变、字段和子目录）通过。首轮待处理条目位于滚动视口外，win-p7-knowledge-r2 等过渡结束后滚动到条目，保留可见与视口断言。筛选、展开编辑、创建、读写复测通过。 取证原件在本成员临时目录 tasks/17-integration/，保留首次结果。视觉对照与整合验收另列于 [U17](17-integration.md)。

## 组合 02 连续操作 · 交回待验

[原票](../tasks/06-inbox.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dg/report03.md)

2026-12-14。已核对派遣、提交范围和 git show --check。33e9d49b20478eb97270b2d746be4e4c8c9b7b78 实现收件转任务和档案的回执重试、跨端读回与撤权用例。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 联合任务和档案

2cdef183f，联合临时目录 tasks/02-workbench/。win-inbox-1 两例在已整理切换后点卡片，未显示详情。win-inbox-2 以当前标签和滑动终态为前置条件，均可打开原对象。任务保存到桌面读回，返回入口尺寸与九点命中未满足。档案 Web 进入后超时。win-inbox-3 明确右下角命中标题栏且按钮小于 44，第二例未等到引擎就绪。使用现有触控变量调整返回入口和标题预留，待复验。

### Windows 首次触控修正与档案定位

a91ae144f 的 win-inbox-4 任务通过。档案的“校样”文件夹可见，10 秒内点击被“笔记列表”对话框的 notes-archives-tree 遮挡。跨模块传入档案目录时 Web 导航没有保留选中文件。对 archives.read 有版本的档案传入 index.md，确无正文文件的仍按目录定位。win-origin-red 所选 4 条中只失败可用的档案正文路径，win-origin-green 全文件 27/27。

### 跨端复验

[组合 02](../../process_2026-12-13-program-system-alignment/evidences/02-workbench.md) win-inbox-5 已核对校样子目录、正文、附件及撤权。归档流程在冻结清单按 archives-tabs 和 session-archives 复查。
