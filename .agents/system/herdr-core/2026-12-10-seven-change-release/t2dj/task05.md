# #24 07/08 首页真实摘要与停用来源暂停

Lead t2dd，本机 Core 执行者 t2dj。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-ui。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。按 task04 接续。将 automations.plans.summary 直接改为 PlanService/PlanDatabase 的真实有界聚合（enabled/blocked/next、来源/设备/授权/全局状态准确，next 复用共享投影），替换旧 activeRules 汇总，保留首页与 AW4 验证。禁止给客户端枚举所有计划、读全历史；协调 t2df 由其单写 UI，将首页接到统一摘要。落实 AW6，已建用户计划在来源停用时，获准工作台仍可主动从 enabled 暂停，保存同计划/预期修订以阻止恢复后执行；不得扩张同类 resume/runNow、读写 Vault、外部调用、foreign-owner、缺失来源或内置定义等其他授权。用实际跨来源状态与策略、幂等冲突、拒权单测验明。新增必要代码后把服务契约发 t2df/t2dr，给我回执。当前 #24 06 安全终端问题和 core boot 不触及。仅单文件 /tmp/huhu-seven-run 12；前端由 08，tests/e2e/workflows/automation-center.spec.ts 独写 t2dr。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dj/report05.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
