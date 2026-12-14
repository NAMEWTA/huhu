# #28 01 独立的普通终端服务与会话归属

Lead t2dd，本机 Core 执行者 t2df。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/four-issue-linux。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。继续报告一中可安全独立交付的 #28 01 部分：为普通本机 shell（无受保护凭据）、交互工作台和已授权内部调用提供规格中的 homecliTerminal.launch 通用入口，复用现有 SessionsService 与 HC，验证 cwd、平台 shell、请求重放/并发、目标归属、实例重连读取普通输出、外部无绑定拒绝。保留受保护凭据的保密与现有授权，不加入任何使外部工具或 HC 历史可提取这些凭据的通路；不要把减小范围当作整票通过，不伪造 env 支持。保留当前合法调用直到替换其真实消费者，避免未使用的假接口与兼容别名。仅做符合最终规格且不改变凭据边界的独立实现及真实消费者。按 /tmp/huhu-seven-run 12 单文件回归。若发现普通路径已完全满足，请给出直接证据及实际可交接契约。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2df/report03.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。
