# 从上次工作继续 · 整体验收

2026-12-21。已交付 [七项批注](source/annotations.md)，见[规格](spec.md)、[设计选择](decisions.md)、[交互原型](prototype/index.html)与[走查记录](prototype-review.md)。用户授权实施者决定细节。未把委托设计写成逐屏确认。

## 对象与复测

- 基线 `0435896014cab767023fe4b7bb66493c676133c8`，实现提交 `92acd999970c9f13bf8c2be22a0f7639e41eafe4`。首轮合并提交 `01ff4784e3e9791b70e8e1bd7299572599c446fa`，树 `bac0c347c152cca849a74b16e8c326046941f87c`。集成时检查基线、任务提交和合并双亲，首轮树与本机验收的跟踪文件相同。首轮发行的 Linux 单测发现 3 项剪贴板测试未注册处理程序，未生成草稿。修复用例后，第二次合并提交 `f101e870677b3adac6892815c5e6d457b1d24b8c` 的树为 `0b2d60dd6d1244f32366f21b110b1885f4dc9251`。仅改测试与证据，应用源文件和构建输入未变。
- Windows 独立桌面、真实 Electron 工作台、无头 Chromium 和临时资料库。静态原型单独检查 1280 与 390 px。桌面应用最窄窗口为 820 px，320 与 390 px 验证用渲染视口或手机浏览器模拟。未测试物理手机、用户真实数据、macOS 原生窗控手动操作或 POSIX 目录权限。
- 本机逐文件 `pnpm exec vitest run` 验证 startup-vault、tour-entries、app-shell-motion、system-motion、public-host、web-location 与 ssh-panels，合计 147 项通过。工作台应用测试有 act 提示。剪贴板首次失败 3 项，修复后原断言 3 项和启动记录 2 项通过。全仓 `pnpm typecheck` 在首轮合入后重新执行通过，补正后又运行桌面端类型检查。format:check、lint、knip、根构建通过，桌面编辑器冲突 A/B/C 均为 0。
- Playwright 在隔离桌面运行，`--workers=1`。以文件路径和 `-g` 指定启动页、U02、T3、U16、P7、DataTable、知识视图、M04、M11、MCP 管理、U08、P1。综合批次 24 项通过，0 失败，0 跳过。补测 B01、12 标签、只读重启与 ACC-WB-03 共 4 项通过，0 失败，0 跳过。其中重启是扩展后重跑。未在本机重复运行完整发布流水线。
- 本地忽略目录 `temp/skills-hub/dev/2026-12-21-workbench-navigation/` 中的 e-delivery-node.log、e-extra-node.log、typecheck-product.log、build4.log、screens-node.log 为可复核原件。历史失败和复验依据见各票。首次样式检查发现自定义属性未分层，随后发现跨包引用，现已通过归属、分层和重复检查。版本与证据目录结构另行核对。

## 逐项结果

| 原批注 | 交付与验证 |
| --- | --- |
| 1 | [上次成功选择、只读与安全回退](evidences/01-vault.md) |
| 2、4 | [通知与调用记录共享间距](evidences/02-panel.md) |
| 3 | [独立 MCP 管理与浏览器回读](evidences/03-mcp.md) |
| 5 | [笔记标签和知识工具共用一行](evidences/04-notes.md) |
| 6、7 | [原位展开、键盘操作和对比度](evidences/05-rail.md) |

## 收尾与反思

复查本轮对话、批注、现有工作台和历史 UI 排障记录。采纳两条改进。移动模块时核对 URL 刷新、历史与状态入口，核对界面时区分树节点和吸顶副本、选中背景和透明触发器。已分别回填[能力网关](../../../../notes/context/mcp-gateway.md)、[设计系统](../../../../notes/context/design-system.md)与[排障记录](../../../../notes/errors/electron-e2e-and-ui-pitfalls.md)。[工作台](../../../../notes/context/workbench.md)保留 D-26 避免存储目录列表的依据，仅允许一个经过核验的本机选择。未将本次授权推广成自动发版或安装规则。未改变公开连接协议或扩大工具权限。

## 发布

[正式版 v0.0.19](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.19) · [发行、常规 CI 和摘要核对](../../../../../ops/runs/2026-12-21-huhu-v0.0.19/summary.md)

第二轮 Windows、macOS 与 Linux 桌面各通过 6 项，均跳过需单独启用的凭据专项用例。服务器通过解包与对外访问验证。公开前后逐项核验两个阶段的校验清单和五个附件，确认最新正式版。截至 2026-12-21 11:36（台北），分支和标签常规 CI 仍在执行。两条流水线的 Linux 与 macOS 单测通过，Windows 单测仍在运行，完整端到端套件尚无最终结论。本次没有安装到用户电脑。
