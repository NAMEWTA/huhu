# #25 P39 恢复 Tasks 声明的产品命令

Lead t2dd，本机 Core 执行者 t2dp。工作目录 /home/wta/projects/huhu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。现有清单已声明 tasks.new，请修复真实 Tasks UI 命令注册/执行，从面板调用该命令必须实际进入已有新建任务流程，保持禁用后无命令且恢复后仅一个。读取现有宿主与同域复用路径，保全 Tasks 快速及详细创建并避免新造重复 UI。授权写 plugins/tasks/src/ui 相关最小范围及必要测试，避免其他域和 Host。前端遵循指南，单测用 /tmp/huhu-seven-run 12。交出真实操作与 E2E（必要时扩充 P39），我重建并复验。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dp/report03.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
