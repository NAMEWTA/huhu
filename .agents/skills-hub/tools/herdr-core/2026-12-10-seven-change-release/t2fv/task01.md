# Core 真实运行回归

Lead t2dd，本机 Core 执行者 t2fv。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-core-regressions。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。核对主检出 temp/dev/2026-12-10-seven-release/frozen-d8*/tests.log 及 tests 的固定 hc 版本要求。负责 apps/engine 和 plugins/homecli 的 *.live.test.ts，定位六处旧二进制断言及 HTTP MCP-only 真等待原因。优先检查既有指定 hc 0.1.19 制品/要求，若须固定版本报告实际路径及命令。若用当前受支持 HC，请将服务返回版本与实际测试 CLI --version 比对。保留原生回执、匹配与隔离检查，保留 Codex 固定版本；不用本机用户凭据。只用静态调查和实现，此检出无单测时段。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2fv/report01.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
