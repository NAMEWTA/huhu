# 01 冻结正确性、资源与整机基线

待实施。交付同一候选可重复的功能对照与测量契约，供所有后续票比较。

**直接依赖**　无。接手时核实当前 `main`、现有功能基线及可运行环境。

**责任与边界**　基线负责人负责夹具、行为对照、计量入口与基线记录。业务模块的既有缺陷归原拥有者处理。

**接手资料**　[行为规格](../spec.md) · [验证与计量](../validation.md) · [前次实验与边界](../source/assessment.md) · [全局变更协调](../coordination.md)

**实现与验证入口**　[历史成品整机对照](https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md)、`tests/perf/index.bench.ts`、`tests/e2e/perf.spec.ts` 和 `tests/e2e/motion-perf.spec.ts`。 启动时核对实际分支上的名称、调用方和已有覆盖。功能改动须同时验证真实使用入口与持久化副作用。

## 可观察的交付与验收

- [ ] 固定实施时主干 SHA、候选包、依赖/HC 版本、插件、权限、Vault 散列、设备和限额。分别构造个人桌面、受限 CLI/MCP、Web/H5、空闲后台、终端和文件传输负载。
- [ ] 同输入重复 A/A，预先登记成功标准及排除退化的测量精度。记录可核验的功能输出、权限、返回错误、持久化与重启结果，并验证至少一个故意破坏结果的负对照能使断言失败。
- [ ] 冷/暖、新进程/已登录和磁盘缓存分别标明。记录延迟分布、成功操作数、排队与排空、CPU/操作、全进程树 PSS、磁盘峰值/读写、网络、句柄、进程数。计入初始化、缓存维护和失效。
- [ ] 列出既有 CI 失败、跳过、设备缺失和最早能进行可比测试的提交。未建立可靠基线的旅程保留待补，说明能继续推进的独立票。

实际执行后的正式结论归 `evidences/01-baseline-and-invariants.md`，逐次样本、追踪及故障夹具置于项目根 `temp/dev/<本 Change 目录名>/`。记录实测与未验证范围。
