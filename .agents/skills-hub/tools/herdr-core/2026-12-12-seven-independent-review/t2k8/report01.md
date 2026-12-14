# t2k8 独立实施回执

**任务状态：已独立提交，待 Lead 集中复验。**

| 项目 | 记录 |
|---|---|
| 身份 | Herdr Core `t2k8`，Codex 独立实施 |
| 任务 | P1-04 第一条及旅程 1 冷启动 |
| 原候选 | `2772cebf4` |
| 提交 | `396b7fb0e654c7ee102026a5fdf0204d06e4d9f2` |
| 分支 | `batch/seven-validated-patch` |

## 交付与覆盖

- **旅程 1**　新增 `tests/e2e/workflows/plugin-cold-start.spec.ts`。覆盖全新 Vault 桌面与 Web 首屏、插件列表返回前的导航与卡片、默认三插件运行、其余八项发现、调度数据库及发生记录、CLI 与公开 MCP 工具目录、全部关闭后重新开启。
- **旅程 2**　扩展 `tests/e2e/workflows/automation-mail-chain.spec.ts`。覆盖 Tasks 扫描周期覆盖、To Do 到期提醒、指定修订草稿、Mail 停用受阻、公开 HTTP/MCP 即时拒权、到期零投递、重复启用及无重复计划。明确改期后核对 SMTP 实际投递、Message-ID、发件箱回执及重启前后计数。

两条旅程均设置 JSON 证据附件。按 Modern Web Guidance 完成检索与读取，首屏观察从工作台脚本执行前开始。

仅提交上述两份文件，未修改生产代码或共享 helper，未操作远端。

## 待 Lead 串行复验

```bash
pnpm e2e tests/e2e/workflows/plugin-cold-start.spec.ts -g '旅程 1'
pnpm e2e tests/e2e/workflows/automation-mail-chain.spec.ts -g '旅程 2'
pnpm e2e tests/e2e/workflows/automation-mail-chain.spec.ts
```

第三条用于完整邮件链回归，可合并前一条执行，避免重复运行。

## 未运行与未交付项

按派单限制，未运行单测、E2E、类型检查、lint、构建或安装。实际运行结果及证据附件尚待 Lead 取得，当前不能认定验收通过。

授权范围内的代码已交付，无其他待提交文件。

Lead 已核对并收取独立提交，运行结论由集成验收记录。
