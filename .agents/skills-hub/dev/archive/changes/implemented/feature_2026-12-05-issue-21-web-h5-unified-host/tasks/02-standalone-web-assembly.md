# 02 独立构建 Web，两个宿主共用工作台

**交付**　只构建 Web 即可得到完整静态目录。桌面和浏览器打开各自入口时，看到同一套贡献、按 Vault 绑定的外观和受插件状态过滤的模块。[规格](../spec.md#web-app) · [D01](../decisions.md#d01) · [D11](../decisions.md#d11)

## 直接依赖

本 Change 内无。跨 Change 默认等待 [#25 03](../../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/03-management-projection-and-dependencies.md) 完成 `packages/workbench/src/contributions.ts` 首屏隐藏与 `PluginFilter` 改动后再搬迁（无需等待 `#25 05–07`）。若批次决定提前迁移，Lead 将 `#25 03/06` 的 `PluginFilter` 写入位置切到新装配包。两个 Change 不同时改旧/新装配树。[#25 决定](../../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md)

## 改动边界

- 基础 `packages/workbench/src/contributions.ts` 留在 `@huhu/workbench` 原包。从 `apps/desktop/src/renderer/workbench.tsx` 迁 UI 注册、Provider、`WorkbenchApp`、`PluginFilter`、`appearance.bindVault/setForVault` 至拟新增 `packages/workbench-app`。共享装配不依赖任一 apps 入口，纯路径解析随共享消费者移动。Electron 保有 preload、窗口和退出保存，拟新增 `apps/web` 承接 `BrowserRoot`、bootstrap 客户端和 index。包内相对导入、测试和工作区导出同批切换。
- 迁 `apps/desktop/scripts/workbench-vite-options.ts`、`pdfjs-viewer-assets.ts` 到根 `scripts/`。桌面 renderer 与独立 Vite 配置共用编辑器 alias、Lingui、PDF.js、emoji 与 CSS 规则。Web 导入闭包剔除实际泄漏的 Node/Electron runtime，保留 T3 的层顺序。展示版本的浏览器路径接受公开 bootstrap 的 Host 信息，Web 版本可从本构建取得。
- 产出 `apps/web/dist`，切换桌面编排/打包清单、`engine-supervisor.ts`、桌面 CLI wrapper 和 `tests/e2e/helpers/candidate-web-assets.ts` 的资源处所。删除旧 `apps/desktop/src/web`、旧 Web Vite 配置、`build:web` 与 `out/web` 引用。只有一份工作台源码/构建 helper。所有新增脚本、子包和命令都是实施产物。
- 照搬既有 UI 的装配不等 P1/P2。涉及客户端入口的实施先按 `zh-modern-web-guidance` 执行 search/retrieve。登录页由 03、Host 设置由 04、全模块路径消费由 09 负责。

## 验收与验证

- Lead 在干净产物目录运行拟新增包命令 `pnpm --filter @huhu/web build`。静态目录中可实际打开编辑器、PDF 含中文字体及离线 emoji。仅有 index 或资源存在但请求失败均不满足。（D01、E04、F06、F07 中的装配部分）
- 两个宿主打开同一 Vault 时的模块与顺序一致，首次加载时停用贡献不闪现，切换 Vault 时外观按 Vault 生效。桌面仍可走 native-only 操作，浏览器独立运行。核对包导入图、桌面打包实际资源与新 fixture。
- 实施者只运行受影响的单一文件单测，如 `pnpm exec vitest run packages/kernel/test/web-assets.test.ts`。编写并交 Lead 定向执行拟新增 `tests/e2e/workflows/standalone-web.spec.ts`「独立资源与桌面共用工作台」。实际 Web/桌面构建、包装与截图由 Lead 串行负责。
