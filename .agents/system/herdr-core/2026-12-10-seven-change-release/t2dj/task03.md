# #21 04/05 公开 Host 与 headless 真实入口旅程

Lead t2dd，本机 Core 执行者 t2dj。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-ui。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。沿 #21 03 的正式交接 06364d1e，按 tasks/04 与 05 编写缺少的 public-host-routing.spec.ts、headless-control.spec.ts，走产品入口（真实 Linux Server/CLI 与真实桌面，loopback 和临时 Vault）。按票核对现有 CLI/工作台设置与错误回执，并补齐这些独立部分，涉及可见 UI 先执行指南。#24 07 尚未交出 boot.ts，绝不修改或用替代启动器绕过该接线；需要哪些接线和实际调用方在回执标明。不得改 tests/e2e/shell.spec.ts、workbench.tsx、apps/engine/src/boot.ts、Server 发行包工作流。真实 fixture 的凭据与进程仅在隔离环境内。E2E 只写，由 Lead 在 boot 交接后实跑。单文件验证用 /tmp/huhu-seven-run 12。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dj/report03.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
