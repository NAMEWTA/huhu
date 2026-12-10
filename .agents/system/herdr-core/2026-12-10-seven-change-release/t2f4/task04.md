# #21 06 发行包 HTTPS 反代验收

Lead t2dd，本机 Core 执行者 t2f4。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-detail-controls。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。仅写一个独立 linux-server-reverse-proxy.spec.ts 及必要的该 spec 专属 helper，使用发行包随附 deploy/nginx.conf 作为实际反代、临时自签证书（只在单次浏览器上下文信任）、临时容器或已有 nginx、本机环回临时端口及独立 Vault/state。核对原文 #21 06 的 HTTPS 根路径、公开地址、Web 登录/WS 与实际允许的流式下载和访问日志要求（复用已有 HTTP 传输规格，避免重复长套件）；读取现有 public-host-routing 与独立发布包 spec，避免复造。凭据不写报告或日志，验证纯自有本地业务，不改本机系统代理/可信根。无须运行 Docker/E2E，由 Lead 串行执行。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2f4/report04.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
