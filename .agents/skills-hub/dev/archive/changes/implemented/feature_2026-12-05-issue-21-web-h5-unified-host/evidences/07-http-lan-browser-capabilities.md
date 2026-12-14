# 07 普通 LAN HTTP 上的浏览器能力

## 固定收支与 SSH 的 UUID

基线 `d1d694976d54458b71b15c634e034ab5ab9d8105` 在本机真实 LAN 网卡上启动公开 Host，Linux Chromium 158.0.8127.18 登录并加载从该提交构建的工作台。普通 HTTP 提供 `crypto.getRandomValues`，`crypto.randomUUID` 为 undefined。点击账本的「新建固定收支」和 SSH 设置的「添加高亮规则」都抛出 `crypto.randomUUID is not a function`。复现使用实际按钮、Engine 和临时 Vault。夹具负责将公开监听接入 Engine、经真实协议登录，并将该测试进程的 umask 设为 0077。[普通 LAN 复现](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-before.log) · [基线构建](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-build-before.log) · [已知默认权限问题](04-public-host-routing.md)

提交 `9ffd51044ed8a8ea7bce7262309b3542c2a333bb` 将账本三处和 SSH 五处业务 UUID 统一到 `randomUuidV4()`。可用时采用浏览器原生方法，普通 HTTP 使用 16 个随机字节并设置 UUID v4 的版本、变体位。已有计划意图接口调用共享函数。普通请求 ID 继续按现有协议生成。五份定向 Vitest 共 86 项通过，覆盖两种浏览器能力、变体位、实际表单与原有计划重试。11 个改动文件的格式和代码检查通过。Modern Web Guidance 的检索与 JavaScript 指南已归入本地原件。[实施回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d0/report01.md) · [格式](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-affected-format.log) · [代码检查](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-affected-lint.log) · [Web Crypto 可用环境](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues) · [RFC 9562 §5.4](https://www.rfc-editor.org/rfc/rfc9562#section-5.4)

Linux 用 `0cd957c9b5a2e787bb7d18ad88a6411640346e36` 的工作台产物，在相同的普通 LAN HTTP 上点「新建固定收支」，成功创建暂停计划并启用。刷新页面后能看到启用状态，从 Vault 再读到同一条规则和合法 UUID v4。SSH 设置里新增高亮规则并保存，刷新后规则文本和 UUID v4 均保留。实际浏览器仍报告 `isSecureContext=false`、`crypto.randomUUID` 缺失。Workbench、Ledger、SSH 和 Desktop 四个包逐包类型检查通过。[Web 构建](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/uuid-pending-web-build.log) · [业务回读](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-after.log) · [刷新复验](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-reload.log) · [固定收支截图](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-ledger-uuid-saved.png) · [SSH 高亮截图](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-ssh-highlight-saved.png)

原运行脚本按当时提交的 Vite 入口构建。工作台迁入独立包后，复跑使用当前构建目录。脚本创建并清理临时 Vault，并从网卡读取本机的实际 LAN 地址。[UUID 操作脚本](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-workbench.mjs)

```bash
runs="$PWD/temp/dev/2026-12-05-program-issues-21-24-25/runs"
"$runs/lead-run" uuid-web-build "$PWD" pnpm --filter @huhu/web build
"$runs/lead-run" uuid-web-reload "$PWD" node --import "$PWD/node_modules/.pnpm/tsx@4.23.15/node_modules/tsx/dist/loader.mjs" "$runs/lan-uuid-workbench.mjs" "$PWD" "$PWD/apps/web/dist" after
```

## 中文笔记与附图、任务编辑、保险箱

在 `ed715901`，Linux Chromium 经普通 LAN HTTP 能保存中文笔记，粘贴的 70 字节 PNG 和 Markdown 相对引用都写入临时 Vault。页面中的图片却处于隐藏状态，不能解码。修复提交 `09aa92f4cf8e83bc550432f57751be0e4f4736ad` 让 Notes 复用已有的、带权限及版本校验的附件读取。离开文档或重连会取消读取并释放对象 URL。编辑器的 Markdown、参考式、Wiki 图片及切换测试 3/3 通过。编辑器和 Notes 两包类型检查通过，固定上游重放 1,544 个文件与本地逐字节相同。[真实失败](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-note-image-before.log) · [失败截图](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-note-hidden-before.png) · [编辑器测试](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/notes-image-unit-formatted.log) · [固定上游重放](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/notes-image-vendor-replay.log)

在 `85858721c50a2b1012e889fc9c6f1ebb9d4bf796` 的干净检出单独构建 Web 后，同一 Chromium 158 经普通 LAN 登录。编辑模式显示实际 PNG，刷新、重开笔记并切换阅读模式后仍显示，两个视图的自然宽度都是预期的 1 像素。Vault 文件匹配原始 PNG 和中文正文。随后在同一会话新建并修改任务，回读保留同一个任务 ID；通过界面创建、上锁、解锁保险箱，服务端回读已解锁。该轮公开监听由夹具接入真实 Engine，测试进程使用 `umask 0077`，浏览器报告 `isSecureContext=false`。[实际操作与结果](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-image-tasks-safe-after.log) · [编辑时附图](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-note-and-image.png) · [重开后阅读](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-note-reading-after-reload.png) · [修改后的任务](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-task-revised.png) · [解锁后的保险箱](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-safe-unlocked.png) · [复跑脚本](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/lan-module-operations.mjs)

同提交的 Linux Electron 用例确认桌面粘贴、拖入、落盘、图片解码和同图去重均通过。[桌面实际入口](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/standalone-desktop-note-image.log)

本票的剪贴板、宿主方法与端点判别仍需在最终 Host/Key 设置和 bootstrap 交接后逐处切换并实测。完整 Linux LAN 旅程和两款手机真机仍待验。[原票及调用点清单](../tasks/07-http-lan-browser-capabilities.md)

## 统一宿主契约

`65a6890d1c204dd66309fe76a3734f5d59027ffc` 将共享工作台消费方切换到桌面或浏览器端点与真实能力目录。31 份定向记录共 540 项通过。`5b21bc3328ec29223e0bb5d8cd91f3f10e7f300b` 修正笔记编辑组件中遮蔽宿主访问函数的局部变量。独立检出的 Web、Workbench 和 Desktop 逐包类型检查通过，Web 重建后通过真实 HTTP LAN 的登录管理旅程。各模块的完整 LAN 使用仍待正式启动接线；Android Chrome 与 iPhone Safari 尚未实测。 [实施回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d4/report03.md) · [Web 类型](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/public-access-web-types-fixed.log) · [新 Web 构建](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/public-access-web-build-fixed.log)

## Linux 实际局域网与桌面读回

浏览器在普通 HTTP 下完成任务新建、笔记正文和附件、手动剪贴、保险箱解锁、账本与 SSH。修复固定收支启用参数后，浏览器成功回执与桌面读回的 planId、意图一致。首次实跑保留了服务拒绝，修复提交为 `849a0ba59`。[首次拒绝](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/lan-plan-result.log) · [完整旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/lan-plan-fixed.log)
