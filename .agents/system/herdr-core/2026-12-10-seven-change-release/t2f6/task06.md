# A09 签收场景实屏采集与并排自动化

Lead t2dd，本机 Core 执行者 t2f6。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。从 5e487a6b9 建独立分支，依据 evidences/13-seven-prototype-screen-pairs.md，在一个限定批次验收入口（可复用历史 capture、视觉清单和现有 spec 附件）真正实现可由 Lead 串行运行的签收原型→同尺寸产品双图+并排取证。优先补此前无实屏的 #21 两宿主、#24 T2 两端、#28 工作区及 UX/核心 UI，复用 #25 和 #27 的现成夹具。只写验收测试与对应测试辅助，保留失败，禁止把不同状态的图片硬拼成通过。只在业务动作成功后截图。提供精确命令。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f6/report06.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
