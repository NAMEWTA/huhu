# #24 03/07 实际计划发生与效果的形式化映射

Lead t2dd，本机 Core 执行者 t2ds。工作目录 /home/wta/projects/huhu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。执行 dev-formal-verify-huhu-domains，旧 periodic-occurrences.ts 已预计退役，基于 b79ec255 的真实 PlanDatabase/plan-journal 和持久 SQLite，对两个原始请求、重复领取、阶段变化、单/双效果稳定、过时回执或错误效果键、重新打开建有限状态模型，明确假设，独立参考模型与真实实现比对，加入能被捕获的定向故障变体和反例。替换旧发生映射，保全原 gate/notes/tasks/owners 检查及已有相应反例，若 Tasks 旧 AutomationsService 构造仍依赖 C01 未就绪就单列。独写 .agents/skills/dev-formal-verify-huhu-domains/ 及该票专属简短映射说明，不改生产代码、其他测试或共享报告。验证脚本由 Lead 在干净提交实跑，不自行运行整份脚本。若发现真实不变量反例先发给我。与其他 worker 共享根检出，只提交本人文件。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2ds/report01.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
