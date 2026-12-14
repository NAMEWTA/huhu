# 03 确认密码、多跳、分栏文件与隧道原型

让用户在真实模块宽度下试走密码登录、逐跳信任、打开文件及设定转发方向，确认哪些动作保留当前终端。

本票的[原型版本与用户确认](../prototype-review.md)已落实，继续核对 01 的领域合同及同状态参考画面。验收进度见文末原报告。

- **规格范围**　S0/S3 体验前置，规格 §1、§3–5，服务 C05、C06 和获邀 Web。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[01 冻结能力合同、来源和四节点基线](01-baseline.md) 提供 Termix 与 Huhu 来源映射、端点/状态矩阵。
- **实施范围**　本票维护[原型](../prototype/index.html)和[版本走查](../prototype-review.md)，补齐同状态对照。原型覆盖授权设置、主机与连接状态，使用模拟数据。

当前实现可从以下位置查阅。[主导航](../../../../../../../../plugins/ssh/src/ui/SshModule.tsx) · [主机表单](../../../../../../../../plugins/ssh/src/ui/HostEditorDialog.tsx) · [文件面板](../../../../../../../../plugins/ssh/src/ui/FileWorkspace.tsx) · [转发面板](../../../../../../../../plugins/ssh/src/ui/ForwardingPanel.tsx) · [项目设计系统](../../../../../notes/context/design-system.md)。

## 验收

- [ ] 先按[决策记录的信息架构表](../decisions.md#2026-11-30-用户截图反馈信息架构)重排导航：侧栏只留主机目录，每个功能只有一个入口，导航行统一左对齐，未连接时不显示会话页签。与[用户截图 14](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/source-screenshots/14-ssh-module.png) 和 Termix 同状态截图并排对照。日期、对话框、表单和数据表使用[界面修复 Change](../../bug-fix_2026-11-30-workbench-ux-repair/spec.md) 的共享原语。
- [x] 走查创建密码主机、草稿测试、四节点链与 B 认证失败，正确呈现作用节点、拒绝/取消与焦点返回。再试共享 C 的影响预览。
- [x] 从当前 pane 打开伴随文件、独立文件视图和传输中心。试走四类隧道的监听位置、保存/启动及固定端口冲突。包括窄屏抽屉、键盘、权限受限和管理授权设置。
- [ ] 对照固定版 Termix 的同场景实际渲染，记录 Huhu 主题、宽度、版本以及用户确认的状态。

## 验证入口

按已确认版本及走查记录核对可见交互，补齐上游同状态渲染。协议、真实网络及性能各自留给对应实施票。[Termix 上游及官方图](../source/issue-20.md)

[本票验收报告](../evidences/03-experience-prototype.md)
