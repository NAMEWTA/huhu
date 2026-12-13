# 虎虎 BOT · 已有协作原型的证据边界

**2026-12-12 重订说明**　下列 12 月 9 日候选稿保持原样。只参考线程、分支回件、两端返回和提案交互。旧名称、配置、模拟 Pi 工具和样例终端不代表当前产品决定。默认入口、全局安装与链接、有效工具、MCP、两类记忆、计划预览和 HC 受理均需按[新版体验说明](experience.md)另取证。未取得用户确认，不能标为当前确认稿。本轮按要求只写 Markdown。

## 12 月 9 日走查记录

[打开离线原型](prototype/index.html) · [行为规格](spec.md) · [工程计划](plan.md) · [验证矩阵](validation.md)

2026-12-09 候选稿。宽屏初始页显示「资料研究组」和「季度资料汇总」线程。窄屏从导航进入群组或个人 Bot。所有操作使用页内夹具，刷新可重走。用户签收及生产端到端结果待登记。

| 可复核的操作 | 应看到的结果 | 关联规格 |
|---|---|---|
| 选择「季度资料汇总」或「例会安排」，发送一条回复再切回 | 两个线程分别保留自己的消息。季度线程显示四位成员、事项 #17 与派遣关系 | P12、P14 |
| 打开 A→B 的「汇总材料清单」，让 B 派给 D。点开 B→D 模拟接收，发回答案；再查看 A→B 的投递与回件并交回报告 | 子请求 req-103 归属于 req-101。D 的回件进入 B 的记录，B 的报告另行回到 A。A→C 保持独立。手机可以从请求详情回焦原关系行 | P13 |
| 在 A→C 分别走查「模拟拒收」和「模拟接收 → 模拟办理失败」；可在「走查设置」恢复示例 | 前者反馈交接前被拒，后者记录已接收后的办理失败。两者保留原请求引用。终端输出、运行结束和业务回件在实现时需要不同的证据 | P07、P13 |
| 完成两条直接派遣，核对事项后点击「所有者验收并关闭」 | 收齐回件后事项仍待验收。所有者确认才关闭，线程新增验收记录。中断、拒收、失败或只读时无法误关本示例 | P12、P13 |
| 从「我的 Bot」分别进入资料助手和私人秘书；打开工具记录；在资料助手中确认、跳过或模拟中断 | 页面显示宿主、Home、人格、会话和当前执行器 Pi。扩展的安装、逐 Bot 选择、加载与工具结果单独展示。问题可答一次，中断会使旧问题失效 | P01–P09、P19 |
| 由所有者处理资料助手的新建 Bot 提案；另从「新建 Bot」直接创建同名身份 | 批准后仅生成一个新的校对助手。拒绝后结案，身份列表保持原状。提案与线程里的工作交接分别结算 | P01、P20 |
| 在宽窄屏切换明暗、只读身份、返回列表；创建 40 个无空格字符的 Bot 名称 | 只读时可以查看记录，派遣动作、扩展回答及发言受限。窄屏返回列表时焦点回到进入时的群组或 Bot。长名称可换行 | P06、P08、P10 |

### 本次实际复核

- WebKitGTK 2.54.3 MiniBrowser 在虚拟显示器中加载原型。分别以 1280、820、819、390、320 CSS px 宽度执行 DOM 交互，176 项断言通过。覆盖嵌套分派、回件归属、拒收与失败、事项独立关闭、线程隔离、提案批准和拒绝、只读、恢复、暗色切换、长名称无横向溢出及手机布局的返回焦点。
- 使用 Node 检查脚本语法，核对 51 个唯一 HTML ID、49 个字面脚本 ID 引用和五个本地资源入口。页面保留原型的三份[核心 UI 示例样式](https://github.com/NAMEWTA/huhu/tree/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/.agents/dev/changes/2026-12-07-core-ui-plugin-contract/prototype/assets)。
- 核对 Modern Web Guidance 的原生控件、可见焦点、反馈和自适应布局指导。命令行搜索的 npm 源在本环境返回 403，本次通过公开源码检索并读取同一项目的指南。[无障碍](https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/guides/accessibility/accessibility.md) · [交互](https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/guides/user-experience/natural-interactions.md)
- 实机手机触摸、读屏、Electron、Windows/Linux 安装包、双设备抢答、真实 Pi 扩展、本地/远程成员撤权、渠道、自动化、长期记忆与崩溃对账由实施阶段逐项取证。以上夹具演示桌面与 H5 的可观察行为。生产写入、外部交付和用户验收分别记入本 Change 的验证记录。

### 包内容与复原

六文件目录指纹为 `6c1cdc5a6e1e321b6865f8088e4c0bcf386d97c3a824710f70cdc4eff2b5ed11`。在仓库根运行以下只读命令可核对相同资源。

```sh
node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/dev/archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/prototype --expect 6c1cdc5a6e1e321b6865f8088e4c0bcf386d97c3a824710f70cdc4eff2b5ed11
```
