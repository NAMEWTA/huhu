# 全系统性能 · Windows 联合结论

[验收协议](validation.md) · [同批候选及复验](../process_2026-12-13-program-system-alignment/evidences/04-acceptance.md) · [原始约束](spec.md)

**未测得可持续容量 G，不能宣称整机提速。** [01 基线](evidences/01-baseline-and-invariants.md) 和 [09 整合](evidences/09-integrated-acceptance.md) 的混合校准，最后一轮 9 次业务结果正确、0 次满足预定期限，2 个进程指标缺测。没有满足条件的负载档位，未做升压、长时容量或跨平台外推。保留首次通知缺失、登记超时和第三轮迟到的原件。以下各项按实际负载独立判断。

| 入口 | 取舍及证据 |
| --- | --- |
| [02 受限全文检索](evidences/02-scoped-search.md) | 保留守卫内规则索引和提前排除明确拒绝项。Windows 四轮 1,008 次对照一致。半数可见时同一请求的 realpath 调用从 20,020 次降至 10,020 次。全可见时无此节省，仍逐项查身份、授权和动态条件。 |
| [03 文件监听](evidences/03-vault-watch-receipts.md) | 有效回执分类局部缩短，独立复核未超过预设噪声。错版读回配对中位慢约 1.99 ms，区间跨零。不给收益数字。 |
| [04 任务](evidences/04-task-detail-and-lists.md) | 千条列表与按需引用通过。首读 10,000 条历史仍访问 70,010 次，约 45 秒，热读中位为 0 次。不能当作冷启动达标。 |
| [05 关系图](evidences/05-task-graph.md) | 保留构造阶段按节点追加边的实现。4,000 边星形图中位 4.85 → 0.15 ms，不含布局和入帧。 |
| [06 Web、H5、笔记](evidences/06-web-h5-and-event-delivery.md) | 撤回使首次可编辑时间和下载量增加的预载。保留平铺目录按游标读取，六对样本在相同文件和权限过滤下 501.233 → 61.107 ms。仅计该页。 |
| [07 审计](evidences/07-external-audit.md) | 保留异常末行隔离和同目录替换，回查写入和 500 条边界。未测断电恢复。 |
| [08 终端、远程、自动化](evidences/08-terminal-ssh-and-automation.md) | 本机 ConPTY 普通流量可顺序读完，保留帧解码器、传输摘要及原时钟。Linux 专项与 Windows 实测分列。 |

原件分别见 `temp/skills-hub/dev/2026-12-08-whole-system-performance/` 和 [V01](../process_2026-12-13-seven-integrated-verification/evidences/01-web.md)、[V02](../process_2026-12-13-seven-integrated-verification/evidences/02-traces.md) 的动效记录。上述观察均未折算为端到端吞吐或倍数。
