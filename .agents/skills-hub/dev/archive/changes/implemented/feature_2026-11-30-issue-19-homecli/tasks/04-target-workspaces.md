# 04 在选定机器管理工作区、文件和 Git

本机与远端可并列显示。用户能维护机器、选择目录、检测 CLI、启动工作区，在目标机预览文件、查看更改和操作 worktree。

- **规格范围**　P3，规格 §2–5，来源 §3、§6、§9.3。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[02 连接已装 HC 并添加真实远程机器](02-remote-transport.md) 提供可定位完整终端地址的远端 transport 与目标引用。
- **实施范围**　机器目录、目标机 I/O、CLI 探测、workspace/document 的归属与导出。机器已有 HC 即可验收，宿主初装另有专票。

当前实现可从以下位置查阅。[空间模型](../../../../../../../../plugins/agent-cli/src/shared/space.ts) · [探测](../../../../../../../../plugins/agent-cli/src/engine/detect.ts) · [文件](../../../../../../../../plugins/agent-cli/src/engine/workspace-files.ts) · [Git/worktree](../../../../../../../../plugins/agent-cli/src/engine/workspace-worktrees.ts) · [导出](../../../../../../../../plugins/agent-cli/src/engine/workspace-package.ts)。

## 验收

- [x] 在机器列表中添加、重命名、登录恢复、按目标 OS/CPU 安装或更新、移除 HC machine，并显示 logout 保活的三种状态。列表只来自 `machine.list`，不读取 SSH 插件的主机。取消/失败保留可诊断记录。
- [x] 在两台有相同 cwd 的主机放不同文件和 CLI，从工作区读取各自文件并开 Shell。只向所选 repo 提交选定范围。删除 worktree 先提示脏修改和未推送内容。断线后不触发本机执行。
- [x] 布局 document 依 Vault/host/Core 分区，用 CAS 处理并发。冷态导出核对采纳的 revision，剥离进程和机器私有绑定。导出过程中不启动 Core。

## 验证入口

沿 [Engine 工作区测试](../../../../../../../../apps/engine/test/agent-workspace.test.ts) 与 [空间导出测试](../../../../../../../../plugins/agent-cli/test/spaces-package.test.ts) 扩展同路径双机 fixture。Lead 在真实连接验证远端内容、工作目录、分支与远程维护状态。

[本票验收报告](../evidences/04-target-workspaces.md)
