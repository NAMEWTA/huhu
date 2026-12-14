# 03 按 Key 签发与撤销短期会话

服务提交 `bd7d0f965febdcf9f85c05a4cf3a4edf4f8c05ae`。每个 Vault 持有会话总量与失败计数，公开监听关闭时只回收该代次。绝对到期、主动登出、重登替换和按 Key 撤销都通过对应的取消信号清理。Linux 用两个 Key、三个会话、两代监听及可控时钟覆盖了这些边界。六项单测通过，集成检出再次通过。[原票](../tasks/03-access-keys-and-browser-sessions.md) · [实施回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cy/report04.md) · [集成复验](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-c7da7bc8-web-sessions.test.ts.log)

用例注入策略和 Key 查询。真实格式 2 Key 文件的结果见下文。Cookie、业务 HTTP/WS、持久回执和草稿另行联验。P1 登录和草稿页面等待固定原型确认，正式部署阈值等待 D02。

提交 `29a6a8502f373479f039bbea2b05e2d8521805f7` 直接替换 `gateways.json` 的存储格式。Web Key 仅签发浏览器会话，Tool Key 经 TokenTable 鉴权。新文件按 0600 原子保存哈希和元数据，撤销写入成功后才清退留存信号。旧格式或不安全文件保全原字节，并向管理调用者报告原因。真实 Engine 可从新文件重开，仅新 Tool Key 能继续访问。三个 Linux 文件 123 项通过；在独立检出重新运行存储 18 项、Engine 入口 4 项和 Kernel、Engine 两包类型检查通过。[交接回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cy/report05.md) · [实际存储用例](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-29a6a850-gateway.log) · [实际 Engine 重开](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-29a6a850-endpoint.log)

公开会话 HTTP 已由真实监听消费，提交 `20bef4a254c8857fe856b4a1fddae156aba695ae`。三个定向文件 33 项通过，覆盖代次、绝对到期、撤销、Cookie、真实能力发现和在途请求中止。在独立 Linux 检出 `d4a33fe366940f1453070e87baec9e33b5d7e830` 复验，Linux Chromium 158 走本机网卡的非安全 HTTP LAN，登录 204，引导 200，HttpOnly Cookie 对脚本不可见，退出和撤销后的引导为 401。相同 Key 重登使用同一草稿范围，换 Key 后范围独立。经校验证书的 HTTPS 反代另签发带 Secure、__Host- 前缀的 Cookie，同一 Key 的撤销同时使两条通道的会话失效。此处使用生产会话、Key 和路由，策略从测试夹具注入，未经过 P1 登录界面。[实施回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cy/report06.md) · [独立 Kernel 回归](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-d4a33fe3-session.log) · [真实浏览器与 TLS 结果](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-d4a33fe3-https-web-session.log) · [可重跑脚本](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/public-session-transports.mjs)

## 登录界面、会话与本机草稿

`65a6890d1c204dd66309fe76a3734f5d59027ffc` 接入公开 cookie 登录、失效冻结、按原 Key 选择恢复、跨 Key 处理与退出草稿选择。用户确认的 P1 访问页在真实 HTTP LAN 的 Chromium 158 验证了无效 fragment 清除且保留路径、表单登录、HttpOnly cookie、生成链接登录第二个浏览器、从第一个浏览器撤销并使第二个浏览器返回登录。主动退出取消后仍能操作，确认退出后 bootstrap 返回 401。此开发验收使用真实 Engine、独立 Web 产物及公开监听组合，夹具另建了专用 Key 文件。正式 boot、持久意图回查、完整草稿编辑旅程及真机留待整合。 [访问测试](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/public-access-ui-source.log) · [登录画面](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/public-access-login-linux.png) · [草稿隔离单测](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/browser-foreign-drafts-unit.log)

## 12 月 10 日接续

`06364d1e` 已在保留的导航分支退役旧邀请/分享服务，接入稳定主体和真实调用方。9 个定向文件共 226 项通过。`9159f413` 合入计划通知作用域后，Dispatcher 复跑 30/30。真实 boot、公开双端与 P40 必须等 #24 07 交接。[开发回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2df/report02.md)

## 12 月 10 日集成复验

构建 `94a03ecbf` 在笔记会话失效后先显示磁盘正文，持有原密钥者显式恢复本地草稿；切换到另一把密钥无法读取正文和原操作回执。两个桌面 C06 跨资料库回归均通过。P40 实测四种入口停用同一插件，桌面所属写入进程重启后，已存工具授权、策略和停用状态仍然一致。[浏览器重新登录](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/web-draft-lifetime.log) · [桌面跨资料库与四入口](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/session-relogin.log)
