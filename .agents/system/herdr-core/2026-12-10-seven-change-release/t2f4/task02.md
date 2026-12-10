# #21 10 服务包 Compose 与 systemd 实跑入口

Lead t2dd，本机 Core 执行者 t2f4。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-detail-controls。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。上一票 85c0476ee 已合入，时段由 Lead 跑。现在写独立可运行的 Linux 服务包 Compose 与 systemd 验收入口，基于 docs/linux-server.md、包内 deploy/{Dockerfile,compose.yaml,huhu.service} 及已有 linux-server-package.spec.ts。只写 tests/e2e/workflows/linux-server-deployment.spec.ts 或必要的该 spec 私有 helpers；沿用实包产品命令，临时 Vault 和 state、独立 unit 名/compose project/本机环回端口，绝不改用户既有服务或家目录配置。核对 PID/ready、实际 HTTP 服务、SIGTERM、重启后同 Vault 身份和无第二写者。Docker镜像若需拉取保留实际结果；不得自行运行 docker、systemd 或 E2E，交 Lead。测试凭据均合成且不可进入附件或日志。无需更多性能分析。请给两项分跑命令与运行前提。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f4/report02.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
