# 07 普通 LAN HTTP 上的浏览器能力

## 固定收支与 SSH 的 UUID

基线 `d1d694976d54458b71b15c634e034ab5ab9d8105` 在本机真实 LAN 网卡上启动公开 Host，Linux Chromium 158.0.8127.18 登录并加载从该提交构建的工作台。普通 HTTP 提供 `crypto.getRandomValues`，`crypto.randomUUID` 为 undefined。点击账本的「新建固定收支」和 SSH 设置的「添加高亮规则」都抛出 `crypto.randomUUID is not a function`。复现使用实际按钮、Engine 和临时 Vault。夹具负责将公开监听接入 Engine、经真实协议登录，并将该测试进程的 umask 设为 0077。[普通 LAN 复现](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-before.log) · [基线构建](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-build-before.log) · [已知默认权限问题](04-public-host-routing.md)

提交 `9ffd51044ed8a8ea7bce7262309b3542c2a333bb` 将账本三处和 SSH 五处业务 UUID 统一到 `randomUuidV4()`。可用时采用浏览器原生方法，普通 HTTP 使用 16 个随机字节并设置 UUID v4 的版本、变体位。已有计划意图接口调用共享函数。普通请求 ID 继续按现有协议生成。五份定向 Vitest 共 86 项通过，覆盖两种浏览器能力、变体位、实际表单与原有计划重试。11 个改动文件的格式和代码检查通过。Modern Web Guidance 的检索与 JavaScript 指南已归入本地原件。[实施回执](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2d0/report01.md) · [格式](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-affected-format.log) · [代码检查](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-affected-lint.log) · [Web Crypto 可用环境](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues) · [RFC 9562 §5.4](https://www.rfc-editor.org/rfc/rfc9562#section-5.4)

Linux 用 `0cd957c9b5a2e787bb7d18ad88a6411640346e36` 的工作台产物，在相同的普通 LAN HTTP 上点「新建固定收支」，成功创建暂停计划并启用。刷新页面后能看到启用状态，从 Vault 再读到同一条规则和合法 UUID v4。SSH 设置里新增高亮规则并保存，刷新后规则文本和 UUID v4 均保留。实际浏览器仍报告 `isSecureContext=false`、`crypto.randomUUID` 缺失。Workbench、Ledger、SSH 和 Desktop 四个包逐包类型检查通过。[Web 构建](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/uuid-pending-web-build.log) · [业务回读](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-after.log) · [刷新复验](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-reload.log) · [固定收支截图](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-ledger-uuid-saved.png) · [SSH 高亮截图](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-ssh-highlight-saved.png)

以下命令从仓库根运行。保留的操作脚本创建并清理临时 Vault，读取本机实际 LAN 地址。基线复现使用 `before` 参数和基线构建的页面。[操作脚本](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-workbench.mjs)

```bash
runs="$PWD/temp/dev/2026-12-05-program-issues-21-24-25/runs"
"$runs/lead-run" uuid-web-build "$PWD" pnpm --filter @huhu/desktop exec vite build --config vite.config.ts --outDir "$runs/uuid-pending-web"
"$runs/lead-run" uuid-web-reload "$PWD" node --import "$PWD/node_modules/.pnpm/tsx@4.23.15/node_modules/tsx/dist/loader.mjs" "$runs/lan-uuid-workbench.mjs" "$PWD" "$runs/uuid-pending-web" after
```

本票的剪贴板、宿主方法与端点判别仍需在最终 Host/Key 设置和 bootstrap 交接后逐处切换并实测。完整 Linux LAN 旅程和两款手机真机仍待验。[原票及调用点清单](../tasks/07-http-lan-browser-capabilities.md)
