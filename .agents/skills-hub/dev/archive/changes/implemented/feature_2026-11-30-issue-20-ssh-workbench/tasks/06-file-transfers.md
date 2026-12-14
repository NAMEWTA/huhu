# 06 把客户端文件可靠传到绑定的 SFTP 目标

通过独立或伴随的文件面板完成远端文件管理与递归传输。编辑冲突可恢复，客户端换页、任务重试不会改错对象。

- **规格范围**　S4 文件，规格 §3，主验 D01–D06。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[04 从密码主机经 A、B、C 登录 D](04-password-route.md) 提供经四节点验证的连接、路由快照与 FileSession 绑定。
- **实施范围**　FileSessions、Transfers、公开文件会话、宿主/浏览器文件适配与文件工作区。提供客户端上传会话与分块回执给 09。桌面仅通过现有宿主桥选择文件。

当前实现可从以下位置查阅。[文件会话](../../../../../../../../plugins/ssh/src/engine/file-sessions.ts) · [公开文件](../../../../../../../../plugins/ssh/src/engine/public-files.ts) · [传输恢复](../../../../../../../../plugins/ssh/src/engine/transfer-recovery.ts) · [文件编辑](../../../../../../../../plugins/ssh/src/ui/RemoteTextEditor.tsx) · [传输中心](../../../../../../../../plugins/ssh/src/ui/TransferCenter.tsx)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#ssh-工作台)

## 验收

- [x] 从所选终端与独立视图做列表、过滤、多选、权限和常用文件操作。递归传零字节、二进制、中文/空格路径，用摘要查同一目标。符号链接不逃出所选范围。
- [x] 覆盖、跳过、保留两者、暂停恢复、断线重试分别核对临时目标与发布内容。跳号或源变更拒绝续传。重复块幂等，磁盘不足/无权限保留原目标及明确失败原因。
- [x] 外部修改触发文本保存冲突时草稿保留，解释服务器 rename 的竞争窗口和恢复办法。区分无 SFTP、SCP/sudo 等能力，Web/桌面/CLI/Engine 路径来源可辨。

## 验证入口

逐文件扩展 [sftp.test.ts](../../../../../../../../plugins/ssh/test/sftp.test.ts)、[传输发布测试](../../../../../../../../plugins/ssh/test/transfer-publication.test.ts)。Lead 以有/无 SFTP 的服务器及不同客户端文件系统验证。CLI/MCP 真实大文件组合见 09。

[本票验收报告](../evidences/06-file-transfers.md)
