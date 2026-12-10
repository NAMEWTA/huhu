# 七项候选 CSS 类名与消费契约

Lead t2dd，本机 Core 执行者 t2fy。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-focus-regressions。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。依据主检出 temp/dev/2026-12-10-seven-release/gate-recheck-03/lint.log 的 80 项 css-classes 失败。先合并当前集成分支 batch/seven-release 的 2f09e838b。清理七项造成的新增类名前缀与无定义使用，并同步真实调用者/已有测试，保留稳定 testId 与已签视觉。三方库控制类若真为外部契约按既有精准来源规则处理，不扩大排除或放开自有类。开发阶段授权你在全机锁空出后串行运行一次定向 node scripts/check-css-classes.mjs（若等锁可交 Lead 实跑），不得全仓 lint。在策略不输出第61项以下时可用临时副本读取完整清单。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2fy/report02.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
