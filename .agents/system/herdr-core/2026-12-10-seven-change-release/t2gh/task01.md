# 逐项修复可视化取图入口

Lead t2dd，本机 Core 执行者 t2gh。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-visual-retest。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。仅写 tests/e2e/visual-audit.spec.ts、visual-stage1.spec.ts、visual-stage2/3.spec.ts 及这些截图专属 helper。主检出 temp/dev/2026-12-10-seven-release/frozen-d4d2*/e2e.log 的 83 项隐性截图失败已改为硬失败，主检出 targeted-088*/repaired.log 及 repaired/results 将陆续写入实跑详情。先逐个比对原日志与这两组场景当前真实产品入口（已有基线修补），随新日志修正确认的问题。保留真实场景、实际可见画面及硬失败，不准调整截图目标或通过强制点击掩盖故障。不得跑重负载，由 Lead 实跑。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2gh/report01.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
