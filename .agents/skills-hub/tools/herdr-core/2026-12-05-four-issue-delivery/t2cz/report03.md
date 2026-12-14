# #21 02 共享 Vite 构建配置回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- task — `task03.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/task03.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report03.md`
- 原票 — [02-standalone-web-assembly](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/02-standalone-web-assembly.md)
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/02-standalone-web-assembly.md`，由 Lead 写入
- 执行结果 — `done`，仅覆盖共享构建配置派发
- 工作版本 — 共享主检出 `/home/wta/projects/huhu`，接手基线 `ac85bc5e284d37a20415d223bd7d267600ae8435`

## 成果与运行指针

- 两个现有入口都向共享 helper 传入仓库根。编辑器别名、Lingui 配置及宏、离线 emoji、PDF.js 资源和 CSS 作用域走同一次装配。PDF.js 由 Notes 的 manifest 位置解析，Babel、React、Lingui 和 Tailwind 构建插件由根工作区解析。计划中的 `apps/web` 可直接引用同一 helper。
- 原桌面脚本已移走。来源台账及压缩逐文件目录指向新路径，保留固定上游来源和补丁分类。Modern Web Guidance 的性能与 CSS 指南用于核对资源由本地提供及编辑器 CSS 分层保持一致。[ORCA 固定提交](https://github.com/stablyai/orca/blob/7041ea022826ec19d627cd3a129b665822e7bf0a/config/build-plugins/pdfjs-viewer-assets.ts)

### 改动路径

- 共享 helper 及两个调用入口。[scripts/workbench-vite-options.ts](../../../../../../scripts/workbench-vite-options.ts) · [scripts/pdfjs-viewer-assets.ts](../../../../../../scripts/pdfjs-viewer-assets.ts) · [apps/desktop/vite.config.ts](../../../../../../apps/desktop/vite.config.ts) · [apps/desktop/electron.vite.config.ts](../../../../../../apps/desktop/electron.vite.config.ts)
- 依赖清单。[package.json](../../../../../../package.json) · [apps/desktop/package.json](../../../../../../apps/desktop/package.json)
- 源台账与项目引用。[scripts/ok-patches.mjs](../../../../../../scripts/ok-patches.mjs) · [docs/upstream/ledger.md](../../../../../../docs/upstream/ledger.md) · [docs/upstream/ok-parity/source-file-catalog.jsonl.gz](../../../../../../docs/upstream/ok-parity/source-file-catalog.jsonl.gz) · [.agents/dev/notes/context/workbench.md](../../../../dev/notes/context/workbench.md) · [.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/reuse.md](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/reuse.md)
- 配置加载回归测试。[apps/desktop/test/workbench-vite-options.test.ts](../../../../../../apps/desktop/test/workbench-vite-options.test.ts)

`pnpm-lock.yaml` 由 Lead 按原锁定版本更新。Lead 联网执行冻结安装，1703 项供应链校验通过，根依赖链接就位。[Lead 安装日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/vite-helper-online-install.log)

### 定向验证

逐文件执行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>`。

| 测试文件 | 观察 | 日志 |
| --- | --- | --- |
| `apps/desktop/test/workbench-vite-options.test.ts` | 1 项通过。Vite 和 electron-vite 的实际配置加载器分别加载现有入口，核对共享插件、别名、Lingui 配置及 CSS 作用域。 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_desktop_test_workbench-vite-options.test.ts.1796474980029848663.log) |
| `packages/kernel/test/web-assets.test.ts` | 1 项通过。Web 静态入口、MIME、业务深链及缺失静态资源响应。 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_web-assets.test.ts.1796474989778656006.log) |

首次新测试把 Babel 插件的 Promise 当成同步插件对象检查。测试等待插件解析后重跑通过。[首次日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_desktop_test_workbench-vite-options.test.ts.1796474960804842685.log)

## 阻碍与接续

无执行阻碍。当前可验收构建命令如下。

- `pnpm --filter @huhu/desktop run build:web` 输出 `apps/desktop/out/web`。核对 `index.html`、`assets/`、`cmaps/`、`standard_fonts/`、`wasm/` 和 `api/local-emoji/{en,zh}/{data,messages}.json`。在浏览器中打开编辑器，通过真实请求核对字典与 PDF 资源返回成功。
- `pnpm --filter @huhu/desktop exec electron-vite build` 输出桌面静态资源，渲染入口及相同资源集在 `apps/desktop/out/renderer`。桌面可直接运行 PDF 浏览与离线表情用例，核对中西文 PDF、字体加载、中文翻译和 OK 样式隔离。[PDF 查看器验证](../../../../../../tests/e2e/workflows/viewers.spec.ts) · [离线表情验证](../../../../../../tests/e2e/knowledge/editor-parity-shell-mounts.spec.ts)
- 后续独立 Web 装配接 #25 03 的 PluginFilter 与工作台装配交接，再将构建入口、目标静态目录及配置加载测试切到 `apps/web`。

实施者未运行应用构建、全仓或包级类型检查、Lint、Knip、打包、E2E 或截图。真实构建和产品验收由 Lead 串行执行。

## Lead 验收

共享构建代码与依赖提交 `ac03205859915256c9b113531820c154cf67fc59`。冻结依赖安装成功。Lead 已生成第三方说明，唯一区别为这次移动的 PDF.js 路径和对应来源。两个定向文件已通过。实际桌面与 Web 构建在独立 Linux 检出接续。
