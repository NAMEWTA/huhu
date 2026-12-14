# UX12 千条 Next 真正按批次窗口化

Lead t2dd，本机 Core 执行者 t2f5。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-compact-cpu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。已实测同一构建同库 1000 业务条目，完整 DOM 开/关中位 69.2/29.7ms，仅渲染首批24行的诊断 48.5/17.7，恢复 66.6/29.1。实现可单独评估的真正窗口化候选，继续支持所有 1000 行；请复用项目现有虚拟测量逻辑/已锁 TanStack，按现有 NextBatch 粒度或真实窗口渲染，而非永久铺 1000 个占位标题。仅 Next 长组，保留真实滚动几何、现有语义、跨窗口键盘与可访问集合位置/总数、行内操作、展开/收行、返回原行或相邻目标、搜索与深链。若跨虚拟边界需要稳定焦点按真实入口解决。不要因实验移除原版业务或削弱长表 E2E 的行为断言；可以将内部批次类的定位换为真实相邻可访问行。新分支基于当前 b674ee68e，独写 TaskPages/TaskRows/NextTaskWindow/任务CSS/Tasks包依赖与受影响单测试，TasksModule 留给 Lead。独立提交，先不进正式分支；Lead 将用真实三密度、逐步 Tab/AX 与 240 窗口比较，再决定采用。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f5/report08.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
