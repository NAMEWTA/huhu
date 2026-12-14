# UI08 收紧专业内容和上游源码的范围

Lead t2dd，本机 Core 执行者 t2dv。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-ux-motion。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。在当前整合头另开提交，独写 scripts/check-ui-authors.mjs、必要的 ui-author-policy.mjs 与一个独立的 vendor 边界夹具测试文件，勿动 C 的 ui-author-fixtures.test.mjs 和示例。现有 upstreamRoots 按目录一律跳过，且 productionSources 在跳过时不再追它引用的本地适配，不满足 AC4/AC6 的精确第三方范围。先检查 scripts/ok-patches.mjs 已用的固定 vendor-replay.json/orca-replay.json 与源文件归属，逐个已登记来源/角色判断；未登记本地新增的普通控件、从 vendor 回指普通业务模块必须纳入。保留合法上游专业渲染，不能以改目录名/堆整包例外或硬编码消音来过检。诊断含位置与可修正建议，夹具验证新增越界普通按钮、已固定上游与相邻 toolbar 的正反例。不要追改上游源代码或根 lint，生产扫描由 Lead 串行跑。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dv/report12.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
