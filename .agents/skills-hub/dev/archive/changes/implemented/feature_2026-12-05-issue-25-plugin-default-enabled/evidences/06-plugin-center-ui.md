# 06 插件中心工作台交付

`3cf8a859da33a79b6427744e7d7f523d4e1e191c` 交付桌面/Web 共用的插件详情与安装预览。2026-12-10 复算原型目录 SHA-256 得到 `9f6ebd0ae2d2ac3f0b9b5a49514ecd36747d2dd252b15b61a9939ae4fc37ce49`，与用户确认记录一致。本次按 Modern Web Guidance 核对了开关的可访问名称、选中状态及键盘焦点。正式产品的视觉核验待整合候选。[原票](../tasks/06-plugin-center-ui.md) · [固定原型与签收场景](../prototype-review.md)

| 验收项 | 实现与可核对的行为 |
| --- | --- |
| P12、P13、P28 | 详情的单开关绑定 desiredEnabled。清单默认、选择来源与实际状态分列；原因区显示依赖名、只读或激活失败等原因。新增回归以依赖停用且意图开启的样本从原开关直接关闭，检查精确写请求及重读后的 ARIA 状态。 |
| P20、P29 | 双向依赖确认提交 Engine 返回的 alsoEnabled/alsoDisabled；恢复默认单独调用 resetToDefault。取消归还焦点，失败或结果不明后重读列表和偏好。组件样本包含确认集合中途变化、重新授权摘要更新。 |
| P21–P24、P26 | 发现页展示来源、权限、清单默认与摘要；普通安装省略 enable，显式勾选才传 true。摘要变动后重开预览、复位勾选，成功安装进入详情并显示实际状态。 |
| P27、P30、P31、P38 | 桌面和 Web 共用工作台。加载时保留宿主管理，窄屏抽屉选择后回到详情，固定卡片在停用时解释原因，全关后从宿主管理恢复。两端候选核对与分辨率要求见下文。 |

[插件中心](../../../../../../../../packages/workbench/src/plugins/PluginCenterModule.tsx) · [发现页](../../../../../../../../packages/workbench/src/plugins/DiscoverPanel.tsx) · [组件用例](../../../../../../../../packages/workbench/test/plugin-center.test.tsx)

历史提交的三份定向单测共 46 项通过，日志归属与范围见[原实施回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d6/report04.md)。本轮新增断言提交为 `331554000bbd2fba9eaa7ce89c98e64d28f7e1a8`。

本轮在主检出由 Lead 授权时段运行 `/tmp/huhu-seven-run 12 pnpm exec vitest run packages/workbench/test/plugin-center.test.tsx`，2026-12-10 16:08:51 开始，1 个文件、7 项全部通过，耗时 25.52 秒。共享锁内资源检查报告可用内存 26.5 GiB。

## Lead 尚待执行

- Linux 真实桌面与 Web 同状态对照，取 1360×840、390×844、明暗与三档密度；同时检查只读、待加载、失败重读、Esc 回焦与全关恢复。Electron 窄窗受最终桌面最小宽度限制时，以 Web 验证 390px，分别记录实际窗口宽度。
- 在同一 Vault 上走两个客户端的取消、确认、重置以及故障后重读，检查两端最终详情与 Engine 和磁盘偏好。运行 07 列出的 shell P04/P29/P38/P39/P42、P36/P37 与 P40。P40 的改名由 #21 03 直接接手，最终验收由 #21 10 执行。[共享 E2E 与逐例判据](07-fixtures-and-e2e-regression.md)
- 本轮实施者未运行 E2E、截图、构建、全仓类型检查或全量套件。

## 开发桌面同条件对照

在 1360×840、Claude 主题下，浅色与深色各跑默认、紧凑、触摸三档。原型及 `5026efe8` 的真实桌面共取得十二张截图。任务插件的默认意图、运行状态和恢复控件符合原型，页首右侧「固定卡片」「发现插件」「刷新」横向裁切，屏幕文档宽度检查仍显示 1360。`61fc8175` 修正容器宽度归属，并增加按钮实际边界和命中点验证。390×844 的浏览器验收待公开 Host。[十二张同条件原图](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plugin-desktop-5026/) · [真实运行](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plugin-desktop-5026.log) · [修复回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dr/report04.md)

在含修复的 `9c32d34b` 开发构建，Linux Electron 的页首用例通过。1360×840 下六组主题和密度均检查按钮边界和实际命中，再切换到 390×844 检查换行。第二组 12 张截图保留同视口原型。窄视口来自 Electron 仿真，公开 Web 和同库双端仍待正式 Host。[几何验收日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/desktop-9c32-e2e.log) · [修复后截图](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plugin-desktop-9c32/)
