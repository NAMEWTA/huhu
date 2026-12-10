# #24 04 任务模板和跟进派遣回执

Lead t2dd，本机 Core 执行者 t2dm。工作目录 /home/wta/projects/huhu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。仅修复 #24 04 真实 Linux Electron 中 automation-tasks-chain 的模板与跟进回执失败。参见 temp/dev/2026-12-10-seven-release/task-chain-e2e.log、task-observation.log（跟进在 sending 与 claimed/waiting_resource 往复），二进制 SHA 匹配受控 Codex 0.170.0。核实环境/夹具及产品原因；如需真实观察向 Lead 指定最小观测点，由 Lead 运行 E2E。不修改安全约束、弱化断言或增加超时，不改 #28 输出读权。改动仅限 Tasks 与相关调度、夹具。主检出被 Lead 共用，只 add/commit 自己路径。用 /tmp/huhu-seven-run 12 执行定向单文件测试。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dm/report01.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
