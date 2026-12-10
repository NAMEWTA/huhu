# #21 09 浏览器深链、手机工作台与 Tasks 草稿

本次可独立实施的范围已提交到 `batch/seven-navigation`，检出为 `/home/wta/projects/huhu/.agents/dev/worktree/seven-mail`。候选 HEAD 为 `20e5d5d6ed9d1e06df10847880fb38ab2ae2d9d6`。C04 的 HomeCLI 模块接入留给本批 #28 03 后续切片。整票仍待 Lead 的集成、浏览器与真机验收。

## 导航与模块

- 浏览器工作台共用 `WEB_MODULE_ROUTES`、`parseWebLocation` 和 `formatWebLocation`。15 个模块的壳导航写入浏览器历史。首次进入、刷新和历史遍历从地址恢复；拒绝主动离开时回到原历史位置。工作台按插件状态展示真实原因码，包括 `plugin-disabled`。
- Home、Health、Gateway、Plugins 和 Settings 沿用工作台页面与已有分区。Notes 从授权目录定位中文嵌套路径，窄屏使用笔记列表抽屉。Tasks 和 Inbox 按对象 ID 返回原详情，Ledger 按账本和流水 ID 打开只读详情。Safe 在会话解锁、目录可读后核对条目和账号 ID。
- Mail 解析账号及消息定位信息，先核对账号、目录与当前能力，再通过 `mail.conversations.findMessage` 定位可访问消息。Versioning 还原历史文件、版本、Git 区域及选中的文件或提交。Automations 还原 Vault 内计划或发生，同时保留 #24 的原来源导航与编辑离开确认。
- SSH 的主机深链打开主机详情。连接和输入仍使用用户操作及现有授权。共享 `MobileTerminalControls` 只在窄屏、当前可输入终端上出现，使用 `TerminalInput` 与原有 `sendKeys`。支持文本、原生或手动粘贴、Ctrl 组合键、Esc、Tab 和方向键。
- HomeCLI 已具备壳路由与 `useWebSelection("homecli", …)` 接口；单测覆盖工作区目标在浏览器历史中的往返。C04 留项是将真实工作区选择和已获授权的普通终端接入该接口与共享控制条。待写入口为 `HomecliModule.tsx` 及普通终端宿主（当前为 `ScopedTerminal.tsx`，以 #28 03 最终入口为准）。

## T2 主动离开与失效

主动返回、切模块或跳去来源仍经现有详情参与者选择继续编辑、放弃或保存。浏览器后台或主动注销预览时同步取差量；确认失效时通过原会话生命周期冻结，然后在卸载前按 Vault 和 Key 的草稿作用域保存任务 ID、版本、editHash、补丁、意图键及已知的操作 ID。

同作用域重登后，用户须显式核对。如果有在途意图，先由当前身份读取 `/api/v1/operations` 的原回执。已完成时读取最新任务，不重发提交；结果未知时保留草稿。其余可恢复情况读取 `tasks.read`，版本或 editHash 变化时展示两侧字段值。恢复到编辑器和写入服务器是两个独立动作。异 Key、异 Vault 无法读取原草稿。

## 9c32d34b 双亲合并

合并提交 `db0cabce8e71567f5694d22994fa63adae248431`，直接父提交依次为 `e6babc0d0116435e1af01782fa78a89ed0e3a74e` 与 `9c32d34bb4348aff3a4ba433c57a56e7eb705269`。唯一文本冲突位于 `AutomationsModule.tsx`。保留了 AW2/AW4 来源、活动／运行视图、计划目录页内离开检查及浏览器历史恢复。合并后汇总多个计划编辑器的参与者，使壳导航与中心内部切换都能核对未保存的编辑。

核对了 `TaskFollowUp.tsx` 与合入侧相同，acceptance 保留新增一次性跟进场景，GitHub 按计划派发场景及显式 HomeCLI 配置在位，测试工具 Key 仍由 `access.keys.create({ purpose: "tool", … })` 创建。本任务没有编辑 boot.ts、推送、合入主分支或回收 Lead 的检出。

## 已运行的验证

所有 Vitest 均通过 `/tmp/huhu-seven-run 12 pnpm exec vitest run <文件>` 串行运行，每次一个文件。最终结果如下。

| 文件 | 通过 | 覆盖 |
| --- | ---: | --- |
| `packages/workbench/test/web-location.test.ts` | 17 | 15 个模块、中文路径、真实 history 前后遍历、离开拒绝后回滚 |
| `plugins/tasks/test/tasks-module.test.tsx` | 67 | T2 离开、失效冻结、原意图／版本核对、同 Key 恢复、异 Key／Vault 隔离 |
| `plugins/mail/test/motion-adoption.test.tsx` | 5 | 阅读区切换、窄屏返回和焦点 |
| `plugins/ledger/test/motion-adoption.test.tsx` | 13 | 数据表、窄屏筛选与主从返回 |
| `plugins/versioning/test/workbench-motion.test.tsx` | 12 | 版本工作台视图和切换 |
| `plugins/automations/test/motion-adoption.test.tsx` | 8 | 双亲合并后的目录、来源专注、详情与移动焦点 |
| `plugins/automations/test/use-draft-dismissal.test.tsx` | 7 | 合并候选的编辑、未决写、取消与离开保护 |

共 129 个不同用例。Mail 首跑有 3 例因独立 Mailbox 夹具未传新回调失败，补入后复跑 5/5。合并后的 Tasks 首跑有 1 例因新 TaskFollowUp 需要能力发现失败，补入真实计划提交 hook 与夹具能力目录后复跑 67/67。合并后也复跑了导航 17/17、Automations 8/8 和离开保护 7/7。`git diff --check 9159f413..HEAD` 通过，交回时检出干净。

## 未运行的验证与 Lead 接续

按派工约定，本次未运行 Playwright、全仓类型检查、全量单测、lint、构建、打包、截图核对或真机测量。129 例是定向单测结果；实际浏览器、真实服务入口及手机输入法仍须运行验收。

Lead 在整合候选串行运行 `tests/e2e/workflows/h5-navigation.spec.ts` 的四例：

1. 「模块深链与中文路径」覆盖 15 模块逐项直达、刷新、前后遍历及可见禁用原因。
2. 「手机主从在 320、390、819 与 820 像素的导航断点」覆盖抽屉焦点、T2 详情返回与历史恢复。
3. 「T2 会话失效后按原 Key 显式恢复正文」覆盖真实公开会话失效、不同 Key 与原 Key 重登，以及服务器正文／版本保持原值。
4. 「手机主从与终端控制条」通过 loopback SSH 夹具记录远端收到的输入、粘贴和控制键；由真实 Web 工作台发起连接并确认主机。

#28 03 完成后，在同一候选补 HomeCLI 实际工作区深链与授权终端 UI，再跑 `web-terminal-widgets.spec.ts` 对应 Web Agent 接管用例。真实 Android Chrome、iPhone Safari 的中文输入法、横竖屏、键盘、安全区、网络和前后台重连及 P2 截图比较仍待 Lead 验收。
