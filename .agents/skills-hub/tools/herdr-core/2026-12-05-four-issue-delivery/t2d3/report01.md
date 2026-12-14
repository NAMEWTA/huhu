# #21 02 独立 Web 与共享工作台装配回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2d3`
- task — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d3/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d3/report01.md`
- 业务验收报告 — [02 对应报告](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/02-standalone-web-assembly.md)，由 Lead 写入
- 执行结果 — `done`，交回实现与定向证据

## 成果与运行指针

- 代码在 `/home/wta/projects/huhu` 的共享主检出。派发基线为 `ed71590151db39407099682affb511ebaf8ec426`，收尾时 HEAD 为 `09aa92f4cf8e83bc550432f57751be0e4f4736ad`，装配改动由 Lead 统一提交。
- `apps/web` 独立提供 HTML、BrowserRoot 和 bootstrap 客户端。Vite 产出 `apps/web/dist`。Web 版本读取本构建的包清单；既有浏览器版本栏仅在 bootstrap 给出 Host 版本时显示它。当前分享继续使用已运行的邀请和会话入口。访问 Key 页面和最终 `EngineEndpoint` 联合类型仍由原票实施。
- `packages/workbench-app/src/workbench.tsx` 装配两个宿主共享的贡献、Provider、插件首屏与重连过滤，以及 Vault 外观绑定。基础注册表留在 `@huhu/workbench`。原生通知经现有 `host()` 调用，桌面仍负责 preload、退出保存和窗口。共用根 `scripts/workbench-vite-options.ts` 与 `scripts/pdfjs-viewer-assets.ts`，保留 CSS 层顺序、Lingui、编辑器 alias、离线 emoji 及 PDF 字体、CMap、WASM。Modern Web Guidance 检索与获取完成，原入口的 `color-scheme` 声明和首帧外观初始化随入口迁移。
- 桌面开发用 `apps/web/dist`，Electron 安装资源用 `resources/web`，两个 CLI wrapper 同步。Electron-builder 明列桌面 ASAR 构建目录，避免现有检出中的旧产物被带入安装包。安装后检查独立 Web 入口存在。候选缺失入口夹具从候选安装资源复制整份 Web 目录，再临时移走夹具自己的入口文件。生命周期、邮件夹具和现行文档已更新，共享 `web-share.spec.ts` 中的读取由 Lead 同步。
- 新的 [独立 Web E2E](../../../../../../tests/e2e/workflows/standalone-web.spec.ts) 同时可用于源码版和隔离的 Linux 候选，检查根入口与深链、插件栏顺序、停用项、Vault 外观、原生宿主边界、编辑器、离线 emoji、PDF 中文文本及字体和 WASM 请求。
- 静态检查从 Web 入口沿工作区导出和本地源码遍历 559 个模块，未发现 Node/Electron 运行时静态导入或反向 apps 依赖。核对三个 package.json、两个新包的资源类型解析和 Electron 资源映射。旧入口及产物引用在现行源码、配置和测试中零命中。涉及本票的定向 Oxlint、脚本语法与 `git diff --check` 通过。

### 运行入口

- 独立构建 `pnpm --filter @huhu/web build`，输出 `apps/web/dist`。
- 桌面开发 `pnpm dev`。本地生产构建 `pnpm build`，接着 `pnpm --filter @huhu/desktop exec electron-builder --publish never` 可按现行平台矩阵封装。
- 源码版 E2E `pnpm e2e tests/e2e/workflows/standalone-web.spec.ts -g '独立资源与桌面共用工作台'`。
- Linux 候选 E2E `scripts/accept-linux-candidate.sh standalone-web <AppImage> <SHA256> <提交> <Codex路径>`。候选缺失入口回归沿原 `gateway` 模式运行。

### 已运行的定向单测

逐文件经 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 运行，最终 5 份文件合计 18 项通过。

- `apps/desktop/test/engine-supervisor.test.ts`。先观察旧开发和安装资源路径导致 2 项失败，再修正并通过全部 7 项。[初始失败](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_desktop_test_engine-supervisor.test.ts.1796484226736167631.log) · [修正](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_desktop_test_engine-supervisor.test.ts.1796484442764590746.log)
- `apps/desktop/test/workbench-vite-options.test.ts` 1 项通过，实际加载 Vite 与 electron-vite 的配置。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_desktop_test_workbench-vite-options.test.ts.1796484461503066613.log)
- `packages/workbench-app/test/workbench-plugin-filter.test.tsx` 1 项通过，保留首屏、重连和停用项，并断言切换 Vault 的模式与密度。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench-app_test_workbench-plugin-filter.test.tsx.1796484691978793562.log)
- `packages/workbench-app/test/settings-pages.test.ts` 7 项通过。修正 Lead 发现的弱类型约束，改用 `ContributionRegistry.register` 的真实参数。独立包 tsconfig 加入 `vite/client`，为 PDF 与 ELK 的 `?url` 导入提供声明。[定向复验](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench-app_test_settings-pages.test.ts.1796484859583974513.log)
- `apps/web/test/web-host.test.ts` 2 项通过，覆盖当前引导响应与提供 Host 版本的响应。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_web_test_web-host.test.ts.1796484659984644428.log)

### 未运行的验证

worker 没有运行逐包类型检查、构建、打包、Playwright、安装包实机验证或截图取证。干净构建产物、实际 PDF/emoji 请求及候选安装资源仍由 Lead 串行验收。工作区锁文件和实际安装链接由 Lead 管理。

## 阻碍与接续

实现范围内无阻碍。旧 Web 分享 API 仍是本切片的运行入口，后续 Key 与 endpoint 票接续时一并更新相关 E2E 登录步骤。

## Lead 验收

Lead 验收提交 `85858721c50a2b1012e889fc9c6f1ebb9d4bf796`。Web、工作台、Desktop 类型检查均通过；干净检出的独立构建、源码版两端用例、Linux AppImage 两个包内回归及 Web 全目录逐文件比对通过。worker 的终端已回收。[整票 Linux 验收](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/02-standalone-web-assembly.md)
