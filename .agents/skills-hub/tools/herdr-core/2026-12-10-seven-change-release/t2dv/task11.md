# UX12 详情实际呈现的剩余布局与长任务

Lead t2dd，本机 Core 执行者 t2dv。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-ux-motion。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。5d29291e 保留。新构建 ead3e4c0 的 next-row-select-metrics 已出：240/240 显式呈现，打开 P95 66.32–73.40ms、关闭 45.58–50.87ms，慢帧 25–35%，打开长任务 67，关闭为 0；三密度用例通过。以这轮两份真实 trace 定位尚可消除的主要工作，优先查布局最花时的节点与 React/编辑器业务必要性。独写 Tasks 列表/详情内部及对应业务单测。如证明在分栏大小变化产生宽度相关的大量布局，可尝试保持不可见子树布局边界或对分栏测量使用现有策略，保持关闭后列表真实占满与打开后两栏不遮挡，不隐藏可交互内容、不转移渲染到验收窗口外。保留原采样与验收。先说有依据的下一刀并交单差，再由 Lead 用同条件复验；若发现现有指标将空闲也计为慢帧，必须提交同轴反事实证据单列，不更改既有门槛。按 /tmp/huhu-seven-run 12 单文件定向。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dv/report11.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
