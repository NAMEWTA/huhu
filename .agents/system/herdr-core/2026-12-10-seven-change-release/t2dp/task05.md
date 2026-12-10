# #24 09 规模基准与注册示例的独立夹具

Lead t2dd，本机 Core 执行者 t2dp。工作目录 /home/wta/projects/huhu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。依 #24 09、A8 开发现阶段独立就绪的注册证明与 1,000 计划/100,000 发生规模基准，使用实际 SQLite schema 及生产查询/分页/恢复路径，记录固定种子、冷暖 P50/P95、计划与发生数、EXPLAIN QUERY PLAN、重开恢复与正确性。复用既有 fixtures/registration 动作与实际权限；仅写该票 fixture、单测、规模脚本和相应新增独立 E2E。不得改当前其他作者的 PlanService/management/index.ts，遇性能或契约缺口回告。只用 /tmp/huhu-seven-run 12 跑小样本定向单文件；全尺寸由 Lead 持锁实跑。保留 #24 09 整体验收与还未就绪的工作台部分。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dp/report05.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
