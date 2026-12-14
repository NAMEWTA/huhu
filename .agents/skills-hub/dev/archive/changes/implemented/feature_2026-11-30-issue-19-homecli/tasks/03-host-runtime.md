# 03 首次使用时准备官方 HC 并退出随包分发

用户从首个启动意图直接进入终端。已有 HC 的机器可离线使用，缺少 HC 的宿主自动准备一次，并能从失败恢复。

- **规格范围**　P2，规格 §1–2，来源 §4、§11、§13.1。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[02 连接已装 HC 并添加真实远程机器](02-remote-transport.md) 提供可用的握手、lease 和继续原启动意图的入口。发现与安装可先行，删除随包链须已整合 [#20 02](../../feature_2026-11-30-issue-20-ssh-workbench/tasks/02-independent-runtime.md) 的 SSH 私有本机 Shell 移除结果。
- **实施范围**　宿主发现、用户级安装、版本/更新互斥、桌面注入、根脚本及 CI/包配置。本票仅删除已无 SSH 消费者的分发链。

当前实现可从以下位置查阅。[可执行路径](../../../../../../../../packages/herdr-client/src/executable.ts) · [监督器](../../../../../../../../apps/desktop/src/main/engine-supervisor.ts) · [下载器](../../../../../../../../scripts/fetch-herdr.mjs) · [打包](../../../../../../../../apps/desktop/electron-builder.yml) · [预览工作流](../../../../../../../../.github/workflows/preview-platforms.yml)。

## 验收

- [x] GUI PATH 不全或同名程序并非 HC 时依次核对来源。显式路径错误可诊断。兼容 HC 离线可进。目录查询、打开 Vault 和冷导出均不安装。
- [x] 在无 HC 的隔离用户上两次同时进入，只发生一次有效安装、原意图一次。覆盖取消、离线、管理器归属、过旧/过新 generation，以及新 binary 配旧 daemon。重试与更新后核对其他会话存活。
- [x] 在无 HC 的构建环境生成 Huhu 包，检查锁文件、下载脚本、extraResources、CI 与监督器均已切换。另在有/无 HC 的安装宿主实际启动。

## 验证入口

扩展 [运行时单测](../../../../../../../../packages/herdr-client/test/herdr-core.test.ts)。Lead 分平台核对安装过程、失败提示、进程数与包内资源。本机进入和真实安装分开计时。

[本票验收报告](../evidences/03-host-runtime.md)
