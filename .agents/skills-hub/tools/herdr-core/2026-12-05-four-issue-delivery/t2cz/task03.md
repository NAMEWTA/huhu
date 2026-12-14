# #21 02 共享 Web 和桌面构建配置

本机 t2cz，Lead t2cw。共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，工作检出 /home/wta/projects/huhu。依据 [#21 02](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/02-standalone-web-assembly.md) 独立迁移两个 Vite 共用 helper。先执行 zh-modern-web-guidance 的 search/retrieve。使用同一套编辑器 aliases、Lingui、PDF.js、离线 emoji 和 CSS 规则，迁至根 scripts/。同步修复两个现有构建配置、实际依赖解析、源台账及受影响的已有测试路径。考虑根与 desktop 在 pnpm 隔离下模块解析的差异，使未来 apps/web 的配置能直接引用该 helper。参考现有约定，避免保留旧路径代理或双份配置。

本次只写两个脚本及其直接使用者、必要的准确依赖和测试。工作台装配与 PluginFilter 的搬迁须待 #25 03；不改 boot、各插件实现或用户待确认界面。Lead 接手真实构建，若需要依赖安装或锁文件解析先给 Lead 具体请求，验证名额统一管理。只用现有串行 runs/unit-one 一次一份受影响单测，E2E 只写。不得操作 Git 或另开 agent/worktree。回执 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report03.md，交回所需的真实构建入口与检查点，通知 t2cw。
