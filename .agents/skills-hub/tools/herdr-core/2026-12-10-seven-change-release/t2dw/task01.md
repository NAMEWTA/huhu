# UX12 开发取证准备：动效基线与同候选复用夹具

Lead t2dd，本机 Core 执行者 t2dw。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-ux-perf。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。只写独立 tests/e2e/workflows/ux-motion-budget.spec.ts 及必要的专属 tests/e2e/helpers/ux-motion-*.ts。复用现有 motion-perf.ts、perf.spec.ts、motion-perf.spec.ts 与真实仓库格式，按全仓 UX guide.md 第五节补目前缺的 1000 任务/收件箱/流水真夹具、桌面与 Web 的分离用例（可单独跑桌面基线）、动作/窗口及 trace 取证。先交可在旧 Electron 运行的一条桌面采样，供 Lead 做同条件基线；按真实反馈、渲染帧、实测刷新率报告预算，实际 60Hz 不报 120Hz，失败也落证据。避免重复已有旅程，未承接的逐项列出。不改产品、不执行 E2E、不提前作终审结论。仅用临时 Vault。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dw/report01.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
