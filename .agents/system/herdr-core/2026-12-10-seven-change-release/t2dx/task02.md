# #28 03 普通环境从桌面菜单直接启动

Lead t2dd，本机 Core 执行者 t2dx。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。承接 8445fb04。把已经支持的纯普通环境接入真实 HomeCLI 分栏启动 UI，按 provider 筛选普通 profile 后一次启动；不打开确认/预览或走 launchProtected，不碰凭据库保护边界；旧的已存凭据处理留待用户决策。复用现有核心 Select 及现有 UI，不额外加开关。自建无敏感值的夹具覆盖键盘、普通配置与无配置、错误留在原工作区及原工作区版本，不改 SSH 或 Tasks。前端先 search/retrieve；定向单测 /tmp/huhu-seven-run 12 逐文件；E2E 独立 spec 只写，交 Lead。报告可交接给 #21 09 的实际接口位置，不报 #28 03 整票完成。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report02.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
