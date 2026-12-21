# 把 MCP 归还插件

[实施票](../tasks/03-mcp.md) · [行为约定](../spec.md)

能力网关默认打开 CLI，另有服务端和桌面宿主。MCP 管理只通过插件注册，状态栏和所属插件往返根据实际运行态处理。管理插件、服务监听、工具开放、主体授权继续分开。浏览器模块使用 /mcp-management，协议使用 /mcp。

公开 Host 69 项、Web 地址 18 项、SSH 面板 9 项和工作台应用 22 项通过。Playwright 三项 gateway-availability、U02、U08 和 P1 验证启停路由、错误与取消、刷新回退、独立授权、添加本地来源及重开后的工具标识。首轮查到路由表缺少插件地址，已加入编解码测试并验证刷新。样式归属检查发现插件引用了私有页面类，重新使用 UI 包的 hu-page-gutter，移除旧例外后通过。未连接外部生产服务。

## 验证对象

2026-12-21，在 Windows 独立桌面与无头 Chromium 验收。对象为 043589601 上的 v0.0.19 任务树。命令、测试清单与首次失败按项目本地 `temp/skills-hub/dev/2026-12-21-workbench-navigation/` 下的日志复查。每项单测独立执行 `pnpm exec vitest run <文件>`，Playwright 仅一名 worker。对应的 .log 文件名为 ut-contract、ut-web-nav、ut-ssh、ut-system、e-delivery-node。
