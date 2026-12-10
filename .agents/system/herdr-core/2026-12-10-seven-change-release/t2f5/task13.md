# C09 退役的计划写接口在既有回归用例中的收口

Lead t2dd，本机 Core 执行者 t2f5。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-compact-cpu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。从本检出 HEAD 新建分支 batch/seven-plan-test-consumers，保持上票 HEAD。实际仓库 rg automations.plans.submit 找出 shell.spec.ts、workflows/acceptance.spec.ts、apps/cli/test/engine-lifecycle.test.ts、apps/engine/test/engine.test.ts、plugins/notes/test/knowledge-jobs.engine.test.ts，产品已退役该 API。迁这五个文件到实际 PlanService 的现行来源或中心接口，保留每条过去断言（真实到期、重启结算、Git 两个计划、后台任务）及冲突语义；先核对对应读的 payload 与真实引擎注册，不能增兼容别名或简化成 mock。查同文件是否有对应旧读能力/形状，并在报告列出其他文件同类现存引用供 Lead 协调。只改五个既有测试和确实必要的同文件 fixture。无测试时段，定向单文件/真实 E2E 由 Lead。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f5/report13.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
