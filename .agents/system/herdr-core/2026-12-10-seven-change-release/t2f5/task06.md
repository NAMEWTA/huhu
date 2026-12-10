# UX12 复用日期字段的输入语义与装配成本

Lead t2dd，本机 Core 执行者 t2f5。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-compact-cpu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。主检出 detail-component-cost/test.log 已单差定位两个日期字段约 13–16ms，富文本约 19–20ms，二者去掉才接近一帧；选择器峰不在暖开窗。只负责日期侧。研究 packages/ui/src/components/DateFields.tsx 及 React Aria 的真实 CPU/DOM，结合有缓存合法的现有实现，减少组件初次装配而保留全部分段键盘、读屏、IME、外部日历、时区/DST。必须对没访问过的任务同样有效。优先给可用既有构建切换的真正单变量小探针与实测命令（Lead 跑），不清空字段或延后到无反馈，大改之前以归因区别是否值得。若无依据不改生产。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f5/report06.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
