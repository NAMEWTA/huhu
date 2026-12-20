# 顶部通知灵动岛交付验收

[范围](brief.md) · [规格](spec.md) · [原型](prototype/index.html) · [设计记录](prototype-review.md) · [实施计划](plan.md) · [工作台图解](../../../../../../../docs/workbench.md#通知灵动岛)

2026-12-20，按新功能开发剧本完成顶部通知入口和发布。用户委托设计并免除原型确认，单独授权发布。主类型 feature，原目录 `.agents/skills-hub/dev/changes/2026-12-20-notification-island/`，完成后归档至 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-20-notification-island/`。保留原型 P1、决策、来源、两张票和同名报告。

## 交付范围

- [01 通知验收](evidences/01-island.md) 对应 N1–N5。Windows 本机通过 41 项单测和 1 项真实 Web 旅程。覆盖 320 像素触屏、短窗、1280 像素桌面、明暗主题、未读与已读混排、打开不写入、单条与批量写入、清除和刷新回读。错误、减动、互斥与具体未读数另有组件验证。原型仅使用演示数据。
- [02 发行准备](evidences/02-release.md) 对应 N6。全仓类型、lint、knip、格式、根构建、桌面样式冲突、版本同步均通过。两轮静态检查失败及修正已留证。复查时归档内 P1 资源目录指纹应与设计记录一致。
- [发行验收与校验和](../../../../../ops/runs/2026-12-20-huhu-v0.0.14/steps/002-release.md) 在 Windows、macOS 和 Linux 打包后逐端核对真实应用，通知居中、关闭回焦、写入后读回均成功。每端 6 项通过、1 项跳过。Linux 发行单测 4,529 项通过，48 项跳过。Linux 服务端 1 项通过、1 项跳过。发行 5 个作业成功，无失败。发布后再查 [v0.0.14](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.14) 为最新正式版，四个桌面安装包和一个服务包均与清单一致。
- Linux 无头机截图中文字形显示为方框，不能证明该环境的中文排版。Windows 和 macOS 实图可读。使用系统字体的说明见发行页。未在用户实机安装、拖窗或测试读屏。常规主线和标签 CI 在公开时仍运行，未将其计入通过项。

## 合入依据

| 对象 | 已核对值 |
| --- | --- |
| 起点 B 与合入前主线 P | `a408b31b863d08fdecd92564609ff243c449a916` |
| 功能提交 C | [cf2e2b0ca1308147ef424825a639485ca3b561d8](https://github.com/NAMEWTA/huhu/commit/cf2e2b0ca1308147ef424825a639485ca3b561d8) |
| 双亲合并 M | [70073c2f8a3809b5353ebc1b225495d41d3d6d1c](https://github.com/NAMEWTA/huhu/commit/70073c2f8a3809b5353ebc1b225495d41d3d6d1c)，父项依次为 P 与 C |
| 组合受测树 | `8031ed15832c30c89d2eda71627aae0a38ad18d2`，与 C、M 的文件树相同 |
| 附注标签 | `6326acf989720d3d67b28fa16a6ee568ab098105`，解引用到 M |

在独立集成树无提交合并，复验版本、指纹、证据、差异与无冲突状态。等树的任务检出复跑 Web 旅程 1 项通过。比对组合前后 git write-tree。主检出快进时 PowerShell 限制输出行数提前关闭管道，回读已在 M 且索引干净。无截断复核快进，再原子推送主线和标签。fetch、远端引用和两侧祖先核对通过。主检出的其他任务文档未入提交。归档和操作记录另行提交，标签保留在 M。

## 后续维护

对照本轮原型、实图和断言后，将窗口中点和触屏开合核对写入[工作台维护说明](../../../../notes/context/workbench.md#通知灵动岛)。触屏按钮的可点击高度和可见胶囊高度不同，几何居中通过后仍需检查展开图上缘。仅按本次授权免除确认，不改变其他 Change 的流程。既有 lint 能拦截本轮两类写法，不新增重复规则。后续若要检查 Linux 中文排版，可在装有中文字库的独立环境复拍。项目根 `temp/skills-hub/dev/2026-12-20-notification-island/` 保留本机过程原件，正式记录与可复验路径见上方链接。
