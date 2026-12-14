# 第28项 07 普通终端的无 Go 探针与 Linux 真实旅程

Lead t2dd，本机 Core 执行者 t2dx。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。接 21f51a80 的普通 Codex 用例，该用例已由 Lead 经无 Secret Service、固定 PATH、真实 HC 实跑通过。执行 #28 07 的普通终端第一条完整 Linux 交互旅程和零 Go 探针。覆盖原始 argv、原生交互、退出/重连、窗口改变、键盘与无回显输入，只用普通测试文本。用常规产品入口保存和启动；复用既有夹具，保留原有受保护测试的隔离、断言与语义，消除探针的 Go 依赖处可同迁。不要写业务产品与发布 CI。本票只有 E2E 源和对应命令/脚本夹具，无须运行 E2E。测试需兼容以绝对路径配置 provider 的隔离 HOME，不加载宿主版本管理器。实际 argv 必须来自真实子进程或 Core，勿硬编码当证据。交出最小可复跑的定向路径及候选包脚本的用例计数。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report04.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
