# UX12 千条详情交互成本

Lead t2dd，本机 Core 执行者 t2f4。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-detail-controls。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。本次是实现工作。基线 497044045，真实 1000 夹具与性能历史见 UX12 evidence 12。Lead 的逐组件临时诊断在主检出 temp/dev/2026-12-10-seven-release/detail-component-cost/test.log：完整打开中位 68.4ms，无日期控件 55.2ms，无两个富文本 48.9ms，均略去 33.2ms。诊断不能作为达标。负责日期控件的内联编辑挂载成本，保住已签任务表单、分段输入、日期弹窗键盘/DST 与 AX，全交互完整；提供单差可验证的候选，不改采样器，不移除编辑器，不以延时藏掉工作。写域只 packages/ui 的日期控件实现及对应定向单测。如无可行改进请交具体归因。先读现有控件与实现、按现代 Web 指南工作。无需安装依赖；定向执行交 Lead。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f4/report01.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
