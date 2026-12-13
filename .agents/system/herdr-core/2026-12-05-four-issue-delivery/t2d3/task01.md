# #21 02 独立 Web 与共享的工作台装配

唯一 Lead t2cw，worker t2d3，代码共享检出 /home/wta/projects/huhu。基线 ed71590151db39407099682affb511ebaf8ec426。按 [02 原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/02-standalone-web-assembly.md) 明文允许的提前迁移与新位置交接执行。#25 03 已在 0cd957c9b5a2e787bb7d18ad88a6411640346e36 验过真实 Electron 与 LAN 的首屏等待及重连。它的运行原因与按需投影仍归 #25，指定后续唯一的 PluginFilter 写入位置在新装配包。#21 02 原样保留现有过滤和 Vault 外观，既有 #25 工作台组件回归、滤掉停用入口的行为同时迁移。本项照搬既有界面和运行入口，P1/P2 新页面仍待用户确认。

请完整实施 02 余下装配。迁 `apps/desktop/src/renderer/workbench.tsx` 至 `packages/workbench-app`，基础贡献注册表留 `@huhu/workbench`，共享装配不反向引用 apps。建立 `apps/web` 真实独立包，独立 Vite 构建到 `apps/web/dist`，搬浏览器入口和专属 bootstrap 客户端，删除旧目录、旧 Vite 配置及生产 build:web/out/web 路径引用。使用根现有两个 Vite helpers（ac032058）；保留资产、CSS layer、Lingui、PDF、emoji 以及首次加载的外观绑定。版本信息按原票沿用真实可用输入，保留现有非受阻功能，后续 Key 页面和最终 endpoint union 的责任与其原票一致。切换 Desktop build/dev、Electron 资源清单、Engine supervisor、已安装 CLI 启动脚本，及所有真实资源调用者、测试/夹具、README 的现行路径。测试包或验收夹具也应能从候选自身取得独立 Web 资源，避免依赖开发仓库现成目录。核对主要 import 边界及每个新 package.json 与项目规则；新包沿用仓库当前版本，版本升级在最终候选前由 Lead 做。

包/配置、测试源、必要的发布与构建资源引用在本票由你写。共享 `tests/e2e/workflows/web-share.spec.ts` 和 `automation-center.spec.ts` 保留原本的后续归属，端到端覆盖可写本票 `standalone-web.spec.ts`。其他票的 `apps/engine/src/boot.ts`、`packages/editor`、`plugins/notes`、任务详情、P1/P2 UI 均有独立写者。现有源码引用确需改动超出装配范围时报告证据。Lead 负责 `pnpm-lock.yaml` 与实际 pnpm 安装链接，package 描述就绪时尽早告知；不自行 install、不构建、不跑 E2E。回查所有旧入口生产引用及测试、包边界类静态检查，并保留初始失败和修正的定向单测。每次仅经 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one` 运行一个受影响 Vitest。前端开始先执行 zh-modern-web-guidance 的 search/retrieve，参照已有共享入口和项目复用来源。不能擅改产品选择或加兼容入口。

业务正确性以干净独立产物、两套真实宿主、停用入口、Vault 外观和资产以及候选安装资源为准，由 Lead 最终验证。交同目录 report01.md，写明文件、真实构建/运行命令、已跑用例和未运行项。共享主检出不自行提交、无额外 Agent/worktree。完成以 hc 回告完整回执路径。
