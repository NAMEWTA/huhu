# UX12 任务详情真实耗时与余下开关预算

Lead t2dd，本机 Core 执行者 t2dw。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-ux-perf。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。在现有检出从 3047d0ae 建独立分支，范围为 Tasks 详情/列表及其定向测试；不要改正式采样。1f8305bf 235 左右显式样本请按 JSON 实算，仍有 76 个开长任务。Lead 将在 temp/dev/2026-12-10-seven-release/detail-cpu-3047d0ae 重取当前构建 input→feedback 真实 renderer CPU/trace，生成 input-to-feedback.txt。结合该份真实采样定位开/关最大同步开销，选择针对性、可独立复验的修正，保留首帧完整主要信息/可输入正文、键盘/读屏完整路径、即时可逆、原有分栏宽度与原完整列表。不要重复已否决的索引/窗口化/纯 CSS 猜测或延迟反馈以挪动指标。若产品修改需共享文件先报属权。遇最新数据未出可先查原始结果/旧证据。每次只跑一个受影响的单测文件，通过 /tmp/huhu-seven-run 12 排队。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dw/report11.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
