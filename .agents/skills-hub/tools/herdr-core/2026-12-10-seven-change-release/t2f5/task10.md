# UX D02 剩余对话框条件卸载逐项核对与收口

Lead t2dd，本机 Core 执行者 t2f5。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-compact-cpu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。从 e00c92e34 独立分支。已发现账本记一笔曾用 open 常量而父组件在取消时拆除；Lead 已修 RecordEditor 主表单并接 80ms 减动。请依据 UX D02、票 UX03/05–11 审计仍用条件挂载使应用内动作跳过退场的公共 Dialog/FormDialog 消费（不少直接或通过包装组件的 open 常量）；区别真的缺口、故意卸载上下文、已由控件完成退场的外层清理。先交 Ledger（RecordEditor 附件、Records 等）和其他数目集中的工作台真缺口，再继续其余域，每域独立提交。用已存在的 open/onClosed、保留原值和现有离开防护处理，保持成功提交只回执一次、错误保留、取消还焦、快速重入和禁用中写入等语义。不要重复改已修的 Dialog.tsx 和 motion-perf/ux-motion-journeys；避开 Tasks 长列表和 Inbox 的行布局。交定向单测路径与正常、减动及反向 E2E。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f5/report10.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
