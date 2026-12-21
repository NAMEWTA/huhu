# 交付检查

基于 main `86ccdfe0e250630c01b6d31d5a8935f176ff1c43` 的 v0.0.20 候选差异。Windows、NTFS，C / D 卷分别约 50 / 253 GiB 可用，无 inode 统计。任务前核对可用物理内存和磁盘，串行执行。独立桌面运行打包前的 Electron，Web 浏览器无头运行。

| 操作 | 结论 |
| --- | --- |
| `pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx` | 25/25 通过，含归档权限、币种精度、稀疏收支与查询边界。仍有环境及向导 act 警告。 |
| `pnpm --filter @huhu/plugin-ledger typecheck` | 依赖声明生成后通过。 |
| `pnpm lint`、`pnpm format:check`、`pnpm knip` | 通过，调整最后两条测试后再跑格式与 lint 通过。 |
| `pnpm build` | 通过，桌面渲染与编辑器样式 A/B/C 冲突均为零。 |
| Playwright 单 worker 运行 `tests/e2e/workflows/ledger.spec.ts` 与 `tests/e2e/workflows/ledger-ux10.spec.ts` | 完整专项首次 28 通过、2 失败、0 跳过。仅修正两条用例，按 `-g "AW4 AU16|报表按业务日展开"` 复跑 2/2 通过。另 28 项未重复全跑。 |

首次组件检查存在括号、重复属性和格式问题。修复后发现分组金额格式器缺少导入，24/25 通过。补齐导入，按仓库流程构建 vendor 声明，去掉控件字号覆盖，再次检查通过。界面问题及定向复验见 [总览](02-overview.md)。

专项失败的依据及修正如下。

1. 资料库改成 Honolulu 后，原午夜在该地仍为前一天，旧测试把业务日当成永久日期。按统一时区规则用原时刻计算新业务日，并回读流水确认原时刻未改动。
2. 暂停计划后还存在一个模态层。保留的层是计划详情抽屉。改验暂停确认框关闭、详情仍可见、计划已暂停且无下次运行时间，再回到账本删除并重启插件核对未复活。

本机未跑全仓类型检查、全量单测或全量 E2E。远端常规 CI 与发布流水线各自记录。未改用户资料库、未执行本机升级。产品提交、公开发布、摘要与归档结果在发布后补记。
