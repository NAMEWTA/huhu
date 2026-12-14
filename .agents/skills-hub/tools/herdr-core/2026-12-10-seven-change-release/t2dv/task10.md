# UX12 千条任务实测长任务与慢帧

Lead t2dd，本机 Core 执行者 t2dv。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-ux-motion。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。从当前整合候选 50f2a0ab（含 UI03 新公共控件与 b63599dd）起生产实验分支，继续解决 UX12 实际预算。原 1d9732ce 的 task-return-snapshot-metrics 中 233/240，打开仍有 16–20 长任务/每组，关闭无长任务。首选检查 NextRows 每次 ctx/selectedId 变动全量创建与计算 >1000 TaskRow（上次只 memo 了呈现节点），以及批容器首次开闭的样式/布局。以原全链路真实业务语义为准，保持每行原生 Tab/AX、完整编辑器/正文、光标与滚动，保留基线和历史实验；先读 profile 和原始代码，避免重复旧窗口化/CSS 方案。可写 TasksModule、TaskPages、TaskRows、该域样式及对应定向单测；如需共享组件或编辑器先协调实际范围。每个有独立诊断价值的候选单独交 SHA，Lead 用原 240 窗口采样及三密度 E2E；不要更改预算、采样或人为延迟显示真实内容。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dv/report10.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
