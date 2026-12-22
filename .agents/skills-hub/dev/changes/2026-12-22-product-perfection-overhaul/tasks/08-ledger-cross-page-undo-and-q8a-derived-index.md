# 08 账本跨页 5 秒单删撤销持有者与 Q8-A 派生读模型索引

规格：[spec.md](../spec.md) 第一、二节、[decisions.md](../decisions.md) Q8-A（用户已选定：保持现行 `state.json` 唯一权威真源 + 可随时删除重建的派生索引）、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第一节 B9 与第二节第 7 条（K04）、[performance-engineering.md](../performance-engineering.md) 第四节。
共享上下文：[plan.md](../plan.md) 共享上下文（严禁以“切页立即 flush”缩水 5 秒撤销承诺；严禁修改 `state.json` 唯一权威真源或双写；不默认纳入 Git 同步）。
影响关系：修复卸载清空定时器导致 5 秒内切页丢删除的真实数据一致性缺陷，同时按已选定的 Q8-A 落地内存读模型与可选可删派生聚合索引，消除每次访问全量 JSON 重复解析。
交付：将账本单删 5 秒宽限提升至工作台级跨页持有者（绑定 `(vaultId, bookId, recordId, version, intentKey)`），切至知识库/首页期间持续保留倒计时 Toast 与撤销能力，到期仅提交原库原版本删除（遇版本冲突明确拒绝），切换 Vault 或关窗前弹出结算确认；落地 Q8-A 按修订号失效的内存读模型与 `.huhu/cache/ledger.sqlite` 纯派生可删索引（按库/账本/源版本/业务日/时区失效，只读无缓存自动回退读 `state.json`）；同步将 `plugins/ledger` 2 个游离根文件归位至规范目录并更新全部引用。
直接依赖：无（可与 Wave 1 其他独立切片并行；跨页退出守卫接点仅对接既有 `WorkbenchShell` 退出参与者协议，不改壳层视觉布局）。
边界：唯一写入者覆盖 `plugins/ledger/src/engine/**`、`plugins/ledger/src/ui/Records.tsx` 及跨页待删持有者模块、`plugins/ledger/test/**`；严禁把账本自动加入 `plugins/versioning` 的 `HUHU_INCLUDE`（Git 显式勾选归 `22`）；不在此票拆解 Ledger UI 巨石（归 `21`）。
体验依据（UI 交互参考）：离线原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`（`views-business.js` `renderLedgerView`、`app.js` `startLedgerSingleDelete` / `undoLedgerPendingDelete` / `finalizeLedgerPendingDelete`）。
当前代码指针：`plugins/ledger/src/ui/Records.tsx:183-205,401-435,563,659`、`plugins/ledger/src/engine/store.ts:117-146`、`packages/workbench/src/shell/AppShell.tsx:244-261`（退出参与者注册入口，仅消费接口）；实施前复核行号。

## 实施要点
- 跨页单删持有者必须完整绑定 `(vaultId, bookId, recordId, version, intentKey)`；若新增独立原子单删能力，须同步核对能力描述符、处理器、权限、预览版本校验与单测（遵循 `AGENTS.md`）。
- 派生索引 `.huhu/cache/ledger.sqlite` 严格属于可随时删除重建的派生缓存：启动或查询时发现缺失、损坏、版本号不匹配或只读介质不可写，直接从 `state.json` 重建或内存回退，绝不阻塞读取或覆写 `state.json`。
- 验收必须完整覆盖 7 种存储故障条件（可写、只读库、介质只读回退、Windows 句柄占用、磁盘不足、崩溃中止、重启回读）。

## 验收
- [x] 在账本执行单删后立刻切换至 Notes 或 Home，5 秒撤销 Toast 持续存活；第 4 秒点击撤销准确恢复原记录原版本，不触发删除；到期不撤销仅删除原库原版本记录；由单测（57/57 + 15/15）与独立探针验证（`ledger-ux10.spec.ts` E2E 纳入 Wave 1 门禁由 Lead 串行执行）。
- [x] 5 秒宽限期内外部并发更新该记录版本，到期提交因版本冲突被拒绝且原新版本记录完好；宽限期内切换 Vault 或关闭窗口触发显式结算选项（立即删/撤销/取消离开）；由单测验证（`ledger-ux10.spec.ts` E2E 纳入 Wave 1 门禁由 Lead 串行执行）。
- [x] 删除 `.huhu/cache/ledger.sqlite` 或在只读模式下打开账本，余额、报表与全部票据附件回读 100% 一致；通过 7 种故障矩阵测试（`derived-index.test.ts` 8/8 在整合树复测通过）；`state.json` 格式与 Git 默认排除规则零变更；由 `plugins/ledger` 单测验证。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run plugins/ledger/test/<文件>`；提交 Playwright spec 名单交 Lead 串行执行。
