# 开发交付与归档

桌面与 Linux 服务共用公开 Host。网页访问密钥与工具密钥分离，覆盖登录、撤销、深链、文件流和客户端隔离。

- [复核前候选 6b67391ec](https://github.com/NAMEWTA/huhu/commit/6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d)。目标分支 `batch/seven-validated-patch`。2026-12-13 用户明确由本人后续决定合入 main 与正式发布。本轮按开发范围归档，版本文件中的 0.0.4 为候选号。
- [开发认证与六项修复](../process_2026-12-05-program-issues-21-24-25/review-closure.md)。
- [独立 GPT 6.3 Astra xhigh 开发复核](../../../../../system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md)。分票记录保留当时的过程状态，复核发现及后续结论以本页和批次结果为准。
- [复杂验证](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)独立安排。Web 1280 动效预算未通过。未做人工手操。A01 第二台实体电脑与 G05 Android Chrome、iPhone Safari 真机证据当版豁免，同机独立网络与 Chromium 仿真均单列。
- 归档到 `feature_2026-12-05-issue-21-web-h5-unified-host`。

[批次实测、失败、复验与未运行项](../process_2026-12-05-program-issues-21-24-25/evidence.md)。

## 分票记录

| 验收票 | 开发记录 |
| --- | --- |
| [01 共享主体与入口契约](tasks/01-shared-principal-and-contracts.md) | [实施证据](evidences/01-shared-principal-and-contracts.md) |
| [02 独立构建 Web，两个宿主共用工作台](tasks/02-standalone-web-assembly.md) | [实施证据](evidences/02-standalone-web-assembly.md) |
| [03 用访问 Key 进入工作台并找回草稿与回执](tasks/03-access-keys-and-browser-sessions.md) | [实施证据](evidences/03-access-keys-and-browser-sessions.md) |
| [04 在一个公开端口服务 Web、API、WS 和 MCP](tasks/04-public-host-routing.md) | [实施证据](evidences/04-public-host-routing.md) |
| [05 前台运行 Engine，通过本机管理 Host 和 Key](tasks/05-headless-cli-and-control.md) | [实施证据](evidences/05-headless-cli-and-control.md) |
| [06 在无桌面的 Linux 使用模块凭据并部署运行包](tasks/06-server-credentials-and-linux-release.md) | [实施证据](evidences/06-server-credentials-and-linux-release.md) |
| [07 在普通 LAN HTTP 上完成复制、UUID 操作与权限判断](tasks/07-http-lan-browser-capabilities.md) | [实施证据](evidences/07-http-lan-browser-capabilities.md) |
| [08 浏览器传输大文件、使用数据包并隔离预览](tasks/08-browser-file-transfer-and-preview.md) | [实施证据](evidences/08-browser-file-transfer-and-preview.md) |
| [09 全模块深链与手机工作台](tasks/09-deep-links-and-h5.md) | [实施证据](evidences/09-deep-links-and-h5.md) |
| [10 清理旧入口，在同一候选版本完成端到端验收](tasks/10-integration-cleanup-and-acceptance.md) | [实施证据](evidences/10-integration-cleanup-and-acceptance.md) |
