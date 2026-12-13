# t2kb 独立返工回执

**身份**　Herdr Core `t2kb`，LAN 专项实施者。

**任务**　P1-04 第三条，组合旅程 4 与 #21 F05 固定设备、数据及性能基线。

**提交**　`8d91189e9fc978507b896f6e48ce537127126ac2`

仅新增以下三个文件，未修改生产代码或共享 helper。

- `tests/e2e/workflows/lan-client-baseline.spec.ts`
- `tests/e2e/helpers/lan-client-metrics.ts`
- `tests/e2e/helpers/run-lan-client-baseline.sh`

## 已交付覆盖

- 独立网络命名空间的双容器客户端与 Host，核对非回环 HTTP 地址、实际连接来源及非安全上下文。
- 同一会话完成中文笔记、附件、剪贴板降级、任务双向读写、事件断线补发、Safe 解锁、Ledger 与 SSH UUID、隔离预览。
- SSH 分块上传、大小文件流式下载、长度与 SHA-256 校验、一次性下载授权及原有内存增长门槛。
- 15 个模块在 320px、390px 下的深链刷新、横向溢出和安全区检查。
- 固定样本下分段记录启动、登录、列表、编辑、事件恢复和上传下载的耗时、字节及渲染进程内存。

已执行 Modern Web Guidance 的 search 与 retrieve 流程。

## 待 Lead 复验

在完成构建、满足资源门槛且具备既有 Jammy 验收镜像的 Linux 候选环境执行：

```bash
bash tests/e2e/helpers/run-lan-client-baseline.sh
```

用例名为 `旅程 4 · 独立 LAN Chromium 跨模块读写与 F05 基线`。

原件输出至 `temp/lan-client-<SHA前9位>.<随机串>/`，包含 `lan-client-baseline.json`、`journeys.json`、`run.log`。

## 未运行及未交付项

按授权未启动验证、容器、安装、构建、单测或 E2E。尚无实测基线数值，未判定 P1-04 闭合。

客户端采用同一物理机上的独立虚拟网络环境，每阶段一次实测设计。未使用其他物理设备，未覆盖 Android 或 iPhone 真机。

**交付状态：代码已独立提交，实际验收待 Lead 执行。**

Lead 已收取 8d91189e9。初测未能读回 Chromium 实际参数，补充自动化启动标志后继续验证。
