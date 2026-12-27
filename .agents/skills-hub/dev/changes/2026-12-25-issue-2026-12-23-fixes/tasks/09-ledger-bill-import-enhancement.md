# 09 账本 · 微信 / 支付宝等主流账单导入完善与向导开放

无前置任务。界面对应[走查记录](../prototype-review.md)中的 S9，确认后再实现可见变化。

import-parsers.ts 已能读微信首张 XLSX 和支付宝交易。用脱敏样本补缺口，保留重复检测、转账与退款，确认一次，重开核对流水和余额。

扩展已有定向入口 `pnpm exec vitest run plugins/ledger/test/import-engine.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

- **优先级**：P1
- **所属规格**：[spec.md §S9](../spec.md#s9-账本--微信--支付宝等主流账单导入全面完善与向导开放) · [design.md §2.8](../design.md#28-s9--账本--微信--支付宝等主流账单导入向导-uiux) · [decisions.md D7](../decisions.md#d7-账本账单导入统一按文件魔数与内容特征自动识别并全面补齐微信-csv支付宝新旧版-csvxlsx-与开放引导s9)
- **来源**：[image-21-ledger-bill-import.png](../source/image-21-ledger-bill-import.png)
- **交互原型依据**：[prototype/index.html](../prototype/index.html)（账本 -> 流水 -> 导入账单向导），UI 部分须经 [prototype-review.md](../prototype-review.md) `v5` 确认后开工（引擎解析层无原型阻塞）
- **写入边界**：
  - `plugins/ledger/src/shared/imports.ts`
  - `plugins/ledger/src/engine/import-parsers.ts`
  - `plugins/ledger/src/engine/imports.ts`
  - `plugins/ledger/src/ui/ImportWizard.tsx`
  - `plugins/ledger/src/ui/Backups.tsx`
  - `plugins/ledger/src/ui/ledger.css`（导入向导样式段）
  - `tests/fixtures/ledger/`（新增微信 UTF-8 BOM CSV、支付宝旧版 GB18030 CSV 脱敏夹具）
  - `plugins/ledger/test/import-engine.test.ts` 与新增导入向导定向单测 / Playwright spec

## 实证现状与缺口

1. **后端已有基础框架但遗漏微信 CSV 与旧版支付宝 CSV**：
   - `import-parsers.ts:242` 写死 `source === "wechat"` 只走 `wechatRows(bytes)`（ZIP/XLSX 校验），`ImportWizard.tsx:51` 也仅把 `.xlsx` 识别为微信；微信 `.csv`（UTF-8 BOM + 16 行元数据头 + 11 列）会被误判或直接报错 `微信 XLSX 已加密、损坏或超出体积上限`。
   - `textCsv()` 未剥离 UTF-8 BOM (`\uFEFF`) 且缺 `GB18030` 回退；支付宝 16 列传统网页 CSV 缺 `付款时间`/`交易创建时间`/`商品名称`/`交易号` 列名映射；缺支付宝复合支付方式（如 `招商银行储蓄卡(1234)&红包`）清洗、微信中性划转（零钱通/信用卡还款/全额退款）及误拖加密 `.zip` 的明确解压提示。
2. **向导 UI 发现性严重不足**：
   - 步骤 1 未选文件前不展示支持的平台（微信/支付宝/京东/通用 CSV），无导出指引与示例模板下载，步骤 2 缺少状态筛选胶囊和未匹配账户的一键批量映射。

## 目标行为

1. **字节魔数区分格式（格式与来源彻底解耦）**：
   - 校验文件前 4 字节 ZIP 魔数（`PK\x03\x04`）：含 `xl/workbook.xml` 时走安全受限 `xlsxRows(bytes)`（`wechat` 与 `alipay` 均支持 `.xlsx`）；为普通/加密 ZIP 压缩包时明确提示先使用微信/支付宝 6 位密码解压出 `.csv`/`.xlsx`；其余走文本 CSV 解析（`wechat`/`alipay`/`jd`/`csv` 全支持 `.csv`）。
2. **编码、表头与中性交易规则增强**：
   - 编码升级为 `UTF-8`（自动剥离 `\uFEFF` BOM）→ `GB18030`（覆盖 GBK/GB2312）；`ImportPreview.encoding` 更新为 `"UTF-8" | "GB18030" | "XLSX"` 并同步调整相关单测。
   - 补齐支付宝 12 列新版与 16 列旧版列名（`付款时间`、`交易创建时间`、`商品名称`、`交易号`），自动过滤尾部汇总行；清洗复合支付方式（提取 `&` 前主账户，原串记入 `memo`）；补齐微信零钱通存取、信用卡还款、全额退款及支付宝 `不计收支`/`不与收支有关`/`其他` 规则。
3. **向导 UI 显性开放与高效核对**：
   - 来源名称更新为 `微信账单 (CSV / XLSX)`、`支付宝账单 (CSV / XLSX)`、`京东金融 (CSV)`、`通用 / 银行 CSV`；`detectStatement` 支持微信 CSV/XLSX、支付宝新旧版 CSV/XLSX、京东 CSV、通用 CSV 精准自动识别；
   - 步骤 1 展示 4 类来源能力胶囊、拖拽上传区（显示自动识别结果徽标）、`<Disclosure label="如何导出微信 / 支付宝账单？">` 折叠指引与「下载标准 CSV 模板」；同步更新「导入与恢复」页说明文案；
   - 步骤 2 增加状态筛选胶囊（全部 / 可导入 / 待处理 / 疑似重复 / 已跳过与已导入）与 `proposedAccounts`「一键批量映射账户」条（复用 `ledger.mappings.save` 原子刷新预览）。

## 验收标准

- **AC9.1**：`plugins/ledger/test/import-engine.test.ts` 新增微信 UTF-8 BOM CSV（含零钱通/信用卡还款/退款）、既有微信 XLSX、支付宝 16 列 GB18030 CSV（含复合支付方式与 `不与收支有关`）及伪加密 ZIP 报错回归测试全部通过。
- **AC9.2**：`ImportWizard` 定向单测验证自动探测来源、ZIP 解压提示、状态筛选与批量账户映射闭环。
- **AC9.3**：编写对应 Playwright spec（由 Lead 串行执行），视觉效果与确认原型 `v5` 一致且通过 `node scripts/check-ui-authors.mjs`。
