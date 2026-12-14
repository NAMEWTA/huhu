# 09 共用文件树与图标 · 验收报告

**整合候选验收通过（Linux），明暗主题原型截图对照完成；系统强制颜色截图未验证。** 实现位于 `hc/views`：`eba032dc`（共享树提取）、`ea8d83ae`（笔记接入与锁文件条目）、`86cc6cd7`/`a23a53cf`/`5e1338d9`（验收修复与用例隔离）。

## 分支定向验证（2026-12-04，Linux，Lead）

| 运行 | 版本 | 结果 |
| --- | --- | --- |
| 首轮 | `26fc98f6` | 6 通过、5 失败：笔记改名落盘时序、SFTP 入口、两处共享变更树定位，以及 hc10 一项 |
| 二轮 | `86cc6cd7` | 9 通过、2 失败：SSH 设置页的两个状态区域、同步树虚拟滚动中的点击 |
| 三轮 | `a23a53cf` | 38 通过、2 失败：加跑 `tests/e2e/ssh` 后发现 P05 隐藏文件默认值、H10.2 根目录定位失败 |
| 四轮 | `5e1338d9` | 9 通过：A10 三项、P05、H10.2 三项、A07 独立 Web、B02 获邀 Web。[摘要](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-05/summary.txt) |

- **P05 的根因：** 同一 Playwright worker 共用 Electron `userData`，A10 SFTP 写入的设备偏好带到了下一个用例。修正后，A10 先保存测试前的偏好，用例结束时恢复。组件测试确认菜单、目录树和文件表共用同一份 `showDotFiles`。
- **H10.2 的根因：** Pierre 1.0.0-beta.4 在同一树项按钮里另放了一份带 `aria-hidden` 的截断测量文本，所以 `getByText` 命中两次。组件测试确认根目录只有一行，展开时只请求一次 `/`。
- **复核：** 笔记资源树走共享渲染后，菜单、拖放、保护规则和改名后的重定位不变。实际磁盘改名由 A10 E2E 核对。

## 整合候选验收（`1cf89f5d`，2026-12-04，Linux，Lead）

- A10 三项与 SSH 相关用例在整合头上通过。
- 原型 v5 对照：`stage3-files`、`stage3-files-dark` P1，差异在窗格工具区与标签，不在文件树本身；截断文件名无可见间隙。`stage3-notes` 的 P0 是规格 §5.2 约定：笔记仍留在知识库模块，Home CLI 不嵌入笔记页。[第八轮评审](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r8/b2.md)
- 强制颜色只核对了 CSS，未在系统强制颜色下截图。
- 全量候选结果见 [08 组合验收](08-integrated-acceptance.md)。

[任务与验收条件](../tasks/09-shared-file-tree.md)
