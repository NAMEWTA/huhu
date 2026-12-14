# Wave 5 C · UX10 与 UI04 的 Mail、Ledger

Lead t2dd，本机 Core 执行者 t2dx。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。以上一票 53fd0d82 为基线保留 Notes 分支，复用本检出在新本批分支继续。按 UX10 与 UI04 完成 Mail、Ledger 两模块目录与真实使用路径，领回此前列出的模块内 Toaster 删除，宿主接 UX04。Mail 刷新改共享 .hu-spin。遵守已签原型与 D07，保留邮件/账本专业组件、真实业务副作用。先各自独立小提交，独立 Electron/Web spec 由 Lead 执行。已测账本开发基线 a106b206 在 ledger-before-ux10-metrics，明暗各 20 次，弹窗/锚点慢帧为零，图表下钻打开慢帧 7.1–7.5%，关闭 48.8–50%；这两项超限请对照真实行为。用共享锁 12 逐个单文件；完成后交两票范围实测/缺口。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report07.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
