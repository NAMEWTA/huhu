# UX08 Web 终端网格、进程 PTY 尺寸与光标回读

当前主检出外部 Codex Lead（重启后沿用同一批次），本机 Core 执行者 t2gq。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-web-pty-fit。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。只写 HomeCLI/UI 终端尺寸相关实现及 workbench-baseline.spec.ts 的 UX08、UX09 相关段。在主检出 temp/dev/2026-12-10-seven-release/targeted-04a712*/repaired/results 已有最新 UX08：真实 Web PTY 预期5行读回7行；另检查 UX09 本轮结果。查同例 Web 与 Electron 13 阶段的 JSON 以及 trace。核对窄屏控制条参与布局、ResizeObserver、实测 xterm fit 以及 HC 真实 PTY resize/键盘回读，按真实失配修正。保持普通终端、会话主体、原始字节/光标/尺寸断言，勿放宽测量。仅写及自查，不运行单测或重负载。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2gq/report01.md 原子写入终稿，将终稿路径输出至你的 Core 终端，由外部 Lead 从本目录及 hc read 回读；不自行领下一票。
