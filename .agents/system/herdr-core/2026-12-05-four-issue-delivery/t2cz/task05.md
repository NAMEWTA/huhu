# #21 04 公开路由、Host 和来源判定

本机 t2cz，Lead t2cw。共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，主检出 /home/wta/projects/huhu。公开配置独立分项 `dc37cbeef466f4cc698bc8cca5364c85d6434283`、两代 MCP handler 与 registry `5126fdeb28e8ce237a5c763d76d46332766c4a57`、静态 emoji 修正 `94f193fb9e36b298a4dbc543c524f05c375e9e5b` 均已交接。继续 [#21 04](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md) 在 03 / boot 提交前明确允许的公开请求路径/方法判定与实际 HTTP 路由入口。依设计 D04 的真实直连、反代及 Origin 规则，从实际监听代次与配置取根据，避免第二套状态存储。

实现可由 boot 消费的公开路由函数，通过现有真实端口验证 /mcp、健康/就绪、API、预留附件/OAuth/预览、静态资源、共享表中登记的 SPA 与未知路由的类型和返回；仅使用本票现有入口或按类型注入后续真实业务处理。使用已合入的 MCP handler 和静态资源实现，保留协议路由先后。四个 /api/local-emoji/{en,zh}/{data,messages}.json 是发行包公开的离线编辑器静态资源，Lead 刚在真实 HTTP LAN 验证，未知 /api 则只能给协议错误。[#21 02 证据](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/02-standalone-web-assembly.md)

使用共享 WEB_MODULE_ROUTES 与真实文件。配置直接监听与指定 publicOrigin 分开核对，Web 与 Tool 的来源规则按规格。这次不要决定 D02 生产默认、重写 GatewayTokens、WebSessions 或 boot，不动 UI。现有私有 /mcp handler 保持其已测边界。真实端口适用的定向单测在 runs/unit-one 一次一份；E2E 可编写而不运行。请交接剩余 session/Cookie、能力、WS、发行及 UI 绑定的明确位置和上游依赖，避免拍板尚未确认的产品/界面决定。不得操作 Git 或新增 Agent/worktree。回执 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report05.md，完成后通知 t2cw。
