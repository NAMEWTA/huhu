# #21 Compose 服务启动对账

Lead t2dd，本机 Core 执行者 t2f4。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-detail-controls。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。依赖修复后的真实新包 b1ba93aa 已成功构建镜像；deploy-fixed.log 中 Compose run host init 正常，up 后第一次 readReady 40s 收到零记录，systemd 1/1。请查随包 CLI 与 Compose 启动路径，以及容器 PID 1、stdio、Vault 根挂载与目录权限。测试当前在失败后 down 无法追查退出状态。请在专属 deployment spec 的 readReady 期间识别容器已退出并捕获受限的启动诊断（只允许 state、exitCode、公开类型与已知运行库/目录失败原因，不能落凭据/令牌）。若能实证修产品。Lead 将串行跑期间附运行摘要供你定位，不能用放宽 readiness 判据替代。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f4/report05.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
