# Huhu 整体优化与联合验收

按 [Goal](../../../dev/changes/2026-12-13-program-system-alignment/goal.md) 和[全 GPT 分工](../../../dev/context/team/huhu-development-gpt.md)执行。以 [program.md](../../../dev/changes/2026-12-13-program-system-alignment/program.md) 为接续点，P7 指纹已核对。禁止改动原型、历史证据和外部全局数据。所有检出回 main，仅 Lead 负责集成、验证调度、推送与回收。无发行授权。

## 共享位置与负责人

- 外部 Codex Lead 在本机默认 Core 通过 hc get/read 及回执绝对路径接收，不使用其他终端代收。
- 本机 wta-ubuntu，Core 0.1.22，ID bf341a064d4a7cf3ad684180ce76bddb。无远程选择器。终端实际 HC_TERMINAL_ID 与清单精确匹配，目录为 encodeURIComponent(完整地址)。
- 共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- 项目根 /home/wta/projects/huhu，开工 main 和 origin/main 同为 429675fd3cbb01436078e01055377609d304f8d3。每张派发单标注实际工作目录和同号回执，原件保留在主检出的 temp/dev/ 内。

## 决定与交接

只运行单项验证。首轮 Lead 保留重负载名额，worker 只写代码和测试，不运行测试及工程命令。前端须按项目指令执行 Modern Web Guidance 搜索与取回。禁止再派发。遇同一 Bug 两轮修复仍失败交回 Lead 安排顾问。交付时列明未验证项，业务报告由 Lead 写。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-13-alignment/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-13-alignment/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
