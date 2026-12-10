# #24 09 真实 CLI 与 MCP 管理入口

Lead t2dd，本机 Core 执行者 t2dr。工作目录 /home/wta/projects/huhu。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。按 09 的第 2 条，为实际 huhu call 与 MCP SDK 增加独立 workflows/automation-tools.spec.ts。复用既有真实 Electron/private CLI/MCP fixture（knowledge-combined 等），分别验证同一合成任务计划的只读策略、固定与混合 patch 整笔拒绝、旧修订、重复意图及源行发生数；选择获准并确实声明 externalUse 的动作，核对拒绝原因，真实持久行、发生和来源副作用。拆为两个独立用例使私有 huhu call 可以先在当前桌面启动验证。MCP 临时 tool key 以 #21 03 已交 ca137f92 的 access.keys.create 为准，正式 boot 后才会就绪，勿加旧接口回退。临时新 Vault 内仅使用合成普通任务数据。只写专用 spec 及必要的测试夹具，不改 Host、鉴权、生产授权或根配置。真实协议由 Lead 执行。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dr/report05.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
