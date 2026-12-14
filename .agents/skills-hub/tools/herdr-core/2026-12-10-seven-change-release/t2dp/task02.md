# #25 P39 与 P36 最终行为

Lead t2dd，本机 Core 执行者 t2dp。工作目录 /home/wta/projects/huhu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。P38、P42 已过，P39 遇到新问题：打开命令面板后 getByRole(option) 查不到“新建任务”。查 temp/dev/2026-12-10-seven-release/plugin-shell-fixed-results 与 plugin-shell-fixed.log、plugin-reminder-fixed.log，按实际可见入口/代码判定是命令未注册还是 fixture 查找时机或角色错误，修复并保留对停用/恢复的实际行为要求。P36 如有新失败也处理。不要重复已过的修复。本轮只写 E2E，由 Lead 运行；如果需产品变更请给出可重复原因。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dp/report02.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
