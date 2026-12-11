# UX12 模块与收件箱诊断采样

当前主检出外部 Codex Lead（重启后沿用同一批次），本机 Core 执行者 t2h2。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-launch-reliability。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。按 report02 继续，写一个独立短采样入口，保留真实千条与三次用户连续打断，启用 Chromium devtools.timeline.stack 和 invalidationTracking，可读 Layout/UpdateLayoutTree 发起栈（及必要时 CPU profile）；在同一 spec 可单跑收件箱跨断点。放在主检出 diagnose-ccb57c2cb 里供 Lead 锁内运行；勿把诊断强开到生产或正式计时。请直接给出可以运行的确切命令，报告载明从最新制品定位到原函数的方式。等待新 trace 后按证据处理可优化的同步布局。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2h2/report03.md 原子写入终稿，将终稿路径输出至你的 Core 终端，由外部 Lead 从本目录及 hc read 回读；不自行领下一票。
