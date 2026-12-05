# 02 共用构建配置与独立 Web

共享构建分项提交 `ac03205859915256c9b113531820c154cf67fc59`。现有 Web 和 Electron renderer 两个配置入口加载同一套仓库根脚本。保留编辑器 alias、离线 emoji、Lingui、PDF.js 和样式作用域。两个 Linux 定向测试文件分别通过 1 项。构建插件沿用原先锁定的版本。冻结安装通过 pnpm 的 1,703 项供应链策略校验，第三方说明已重新生成。[逐项回执与日志](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report03.md)

独立 `apps/web`、`packages/workbench-app`、真实首屏贡献及打包入口仍需 #25 03 交付 PluginFilter 和工作台过滤。[原票](../tasks/02-standalone-web-assembly.md)

Lead 在独立 Linux 验收检出冻结 `ac03205859915256c9b113531820c154cf67fc59`，从锁文件安装并运行 `pnpm --filter @huhu/desktop run build`。桌面 renderer 与现有 Web 产物的 PDF CMap 169 个、标准字体 16 个、WASM 13 个、离线 emoji 数据 4 个，四组目录摘要分别相同。Electron 44.9.1 实际打开 PDF 缩放和查找，离线选择 emoji 后保存并重开。两条 Playwright 用例以单 worker 通过。[资源摘要](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-ac032058-static-assets.json) · [桌面用例](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-ac032058-pdf-emoji.log)

首次用 Linux Chromium 通过本机实际 LAN 地址打开 Web 时，四个 emoji 请求返回 404，实体 ID 因导入 Node crypto 无法生成。提交 `94f193fb9e36b298a4dbc543c524f05c375e9e5b` 修复静态资源路由，并用 Web Crypto 的均匀随机数取样生成实体与 Vault ID。再次构建，Chromium 158.0.8127.18 报告 `isSecureContext=false`，两种 ID 均可生成，两个语言的四个 JSON 与 CMap、字体、WASM 的七次实际请求全部返回 200。此项使用同机 Linux 浏览器，真实第二设备、Android Chrome、iPhone Safari 与最终独立 Web 包待验。[修正前](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/browser-web-assets-baseline.log) · [修正后 LAN](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-94f193fb-http-lan-assets.log) · [重新构建](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-94f193fb-desktop-build.log)
