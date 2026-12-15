# Wiki 与记忆 · Windows 联合验收

[原规格 S8](spec.md#s8-真实入口和验收) · [组合 01](../process_2026-12-13-program-system-alignment/evidences/01-knowledge.md) · [同批候选、复验和分发记录](../process_2026-12-13-program-system-alignment/evidences/04-acceptance.md)

本报告只结算 Windows 11 x64 的实际覆盖。原始数据按票保存在 `temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/`，跨模块运行见组合 04。下表关联各票的版本、命令、反例和证据。按未发布阶段规则移除向量实现及分发资源，未处理用户资料库或全局数据。

| S8 | 核对结果与范围 |
| --- | --- |
| A | [01 本地检索](evidences/01-local-search.md) 覆盖中英文、路径、分节和全文重建。能力名单中旧向量入口已消失。清洁输入及缓存检查范围见 [02 分发](evidences/02-distribution.md)。 |
| B | [03 页面](evidences/03-wiki-pages.md) 核对发布、外部编辑、并发冲突、重开及定位深页。原失败保留，复测实际首建、维护、来源和人工内容恢复。 |
| C | [04 联查](evidences/04-recall.md) 与 [05 治理](evidences/05-governance.md) 分主体检查启动快照、排序、范围、历史、超限及撤权。部分授权的导出原先误报冲突，修复后复查 ZIP 正文与清单。撤权后旧领取请求失败。 |
| D | [07 整理](evidences/07-consolidation.md) 与 [08 计划](evidences/08-automation.md) 的 10 组可控时钟用例驱动真实引擎，复核双门槛、暂停、租约和重试。计划中心和知识任务显示同一次发生。未作多日自然驻留。 |
| E | [06 提取](evidences/06-extraction.md) 与 05 联查标记、落盘、导出、遗忘及旧引用。使用受控模型响应，外部付费模型未运行。 |
| F | 发行配置含三平台桌面与 Linux Server。Windows 成品范围见 02。异平台实包、容器及首登重启交由 CI/CD，未在本机运行。 |
| G | [09 词法复用](evidences/09-lexical-reuse.md) 与 01 核对重复查询、单页更新、失效和回收。320 文档样本热查询 P50 从 17.20 降至 3.62 ms，单页更新后从 14.09 降至 1.35 ms，冷查从 15.88 增至 16.50 ms。结论限于同机可见集合。 |
| H | [04](evidences/04-recall.md)、[工具契约](tools.md)及组合 01 交叉核实 CLI、MCP、受邀 Web 的发现、调用、只读、写权与撤销。按原文、记忆和联查区分来源，查询不增加写权。 |

未运行的 XDG Trash 两例和受限符号链接用例详见 05。宿主不支持的路径未计入通过。
