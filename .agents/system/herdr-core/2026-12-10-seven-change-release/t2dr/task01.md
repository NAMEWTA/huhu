# #24 09 中心既有验收旅程迁移

Lead t2dd，本机 Core 执行者 t2dr。工作目录 /home/wta/projects/huhu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。独写 tests/e2e/workflows/automation-center.spec.ts；基线已合入 06 的 b79ec255/2c478845、08 的 7e7911f1。将 旧 observation 专用能力、旧 planReminderOccurrenceId/旧存储、旧目录形状/选择器逐项换成真实统一服务/发生/效果、已签中心。保留 AU/AW 各旅程实际断言与副作用，P36/P37 原验证意图必须保留。若某用例已由新 spec 覆盖，逐项核对覆盖后按零兼容去重，在报告对照原测试名和新证据。不得造假设已可用的 host；公开 host 联验留给 Lead，终端受保护路径不在本票触及。只补 spec，不改产品、不运行 E2E、不自行派发。发现产品问题/缺少接口实证通知我。与其他执行者共享检出只提交自己文件、不切换分支。本票产出供开发态串行复验并在同候选验收。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dr/report01.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
