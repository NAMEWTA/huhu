# Home CLI 持久 Space · 整体验收

**已交付（Linux 验证）。** 10 票全部合入 `hc/frame`，最终候选为 `d16f1475c4304328a05f0755ea14975d747b3af9`（基线为阶段二签收 `28ea5c80`）：

- 完整套件在产品代码相同的 `1cf89f5d` 上串行跑了一次。随后两次提交只改打包验收用例，并在新提交上重新出包，再跑完 16 个打包验收模式。
- 全量中失败的单项都已单独复跑通过；`endpoint-contract` 的超时在阶段二基线上同样出现。
- A1–A16 通过，A17、A18 的自动化部分通过。
- 23 个界面状态与原型 v5（`fd8aa7a8…`）并排对照，无结构性 P0；笔记与 Vault 同步的 3 项入口差异按规格 §5.1、§5.2 保留在原模块。

未验证：真实独立测试服务器、HC 官方发行检测与真实升级、系统强制颜色截图与读屏、Windows 与 macOS；发布仍由 CI 出三平台安装包。

| 票 | 报告 |
| --- | --- |
| 01 机器上的 Space · 02 项目与工作树 · 03 检出启动 | [01](evidences/01-machine-spaces.md) · [02](evidences/02-project-worktrees.md) · [03](evidences/03-checkout-launch.md) |
| 04 外部会话归属 · 05 跨树分栏与焦点 · 06 收起、中断与终止 | [04](evidences/04-external-sessions.md) · [05](evidences/05-pane-context.md) · [06](evidences/06-terminal-controls.md) |
| 07 断线重连与检测更新 · 09 共享文件树 · 10 提交图谱与同步对比 | [07](evidences/07-host-reconnect.md) · [09](evidences/09-shared-file-tree.md) · [10](evidences/10-shared-change-graph.md) |
| 08 双机、桌面与邀请 Web 组合验收 | [08](evidences/08-integrated-acceptance.md) |

A1–A18 的逐项结论、全量与打包验收记录、视觉评审及整合中修复的问题见 08 号报告。各票报告末尾单列未运行的验证，未计为通过。

## 归档

2026-12-04 归档为 implemented，主类型 feature。理由：交付 Home CLI 持久 Space 与相关工作台能力；依据是最终候选 `d16f1475` 的验收。原路径为 `.agents/dev/changes/2026-12-03-homecli-persistent-spaces/`。三个阶段均已合入 `main`（阶段三为 `6178646a`）。
