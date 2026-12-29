# 开源会计软件：参考工作流，不搬整套 ERP

2026-12-29 新增[17 个仓库的机制、反例与取舍](reuse.md)。以下保留首轮对照，版本链接已解析到完整提交。

2026-12-28 阅读各官方仓库的固定历史版本，未下载或执行源码，未把实现、样式或数据复制到产品。发布日期按项目 GitHub Release（UTC）；它们是可复查样本，不宣称是最新版本。国外项目不决定中国账表；国内项目也不能替代财政部制度。下列“设计选择”是本 Change 的推论。

| 样本与许可 | 代码能说明什么 | 本次选择 / 不采用 |
| --- | --- | --- |
| **JinBooks 1.1.0**（2025-06-23，`bc4ef0c64c2d9acba18f40349cdcd4c497d0e962`，[Apache-2.0](https://github.com/jinbooks/jinbooks/blob/bc4ef0c64c2d9acba18f40349cdcd4c497d0e962/LICENSE)） | [建账初始化](https://github.com/jinbooks/jinbooks/blob/bc4ef0c64c2d9acba18f40349cdcd4c497d0e962/jinbooks/jinbooks-persistence/src/main/java/com/jinbooks/persistence/service/impl/BookServiceImpl.java#L90-L122)关联账套制度，初始化科目与账表配置；[资产负债表](https://github.com/jinbooks/jinbooks/blob/bc4ef0c64c2d9acba18f40349cdcd4c497d0e962/jinbooks/jinbooks-persistence/src/main/java/com/jinbooks/persistence/service/impl/StatementBalanceSheetServiceImpl.java#L75-L118)、[利润表](https://github.com/jinbooks/jinbooks/blob/bc4ef0c64c2d9acba18f40349cdcd4c497d0e962/jinbooks/jinbooks-persistence/src/main/java/com/jinbooks/persistence/service/impl/StatementIncomeServiceImpl.java#L150-L194)体现账套与期间/配置。 | 国内账套及按制度初始化值得借鉴；复制模板或把查询中存在 bookId 当作隔离证明均不可取。拒绝随人事工资和服务端架构一起引入。 |
| **Frappe Books 桌面 v0.36.0**（2025-11-06，`2f028f42`，[AGPL-3.0](https://github.com/frappe/books/blob/2f028f42be70a1dbd45bd4c6483d57df2fc64805/LICENSE)） | [公司与数据库文件](https://github.com/frappe/books/blob/2f028f42be70a1dbd45bd4c6483d57df2fc64805/src/pages/DatabaseSelector.vue#L138-L151)；[复式分录与借贷校验](https://github.com/frappe/books/blob/2f028f42be70a1dbd45bd4c6483d57df2fc64805/models/Transactional/LedgerPosting.ts#L110-L151)；[总账筛选](https://github.com/frappe/books/blob/2f028f42be70a1dbd45bd4c6483d57df2fc64805/reports/GeneralLedger/GeneralLedger.ts#L243-L273)、[利润表](https://github.com/frappe/books/blob/2f028f42be70a1dbd45bd4c6483d57df2fc64805/reports/ProfitAndLoss/ProfitAndLoss.ts#L17-L66)与[资产负债表](https://github.com/frappe/books/blob/2f028f42be70a1dbd45bd4c6483d57df2fc64805/reports/BalanceSheet/BalanceSheet.ts#L13-L50)。 | 借“公司选中后打开独立账库”和由分类账派生报表；不把 UI 最近选择当权限，也不照搬其报表格式。原桌面仓库[已归档](https://github.com/frappe/books/issues/1566)，不选作宿主依赖。 |
| **ERPNext v15.75.0**（2025-08-12，`ed50c3d8`，[GPL-3.0](https://github.com/frappe/erpnext/blob/ed50c3d8962690513720a76d4ec38e2a565956cd/license.txt)） | [银行交易分配](https://github.com/frappe/erpnext/blob/ed50c3d8962690513720a76d4ec38e2a565956cd/erpnext/accounts/doctype/bank_transaction/bank_transaction.py#L140-L213)区分未分配金额与对已存在单据的分配；[取消分录逻辑](https://github.com/frappe/erpnext/blob/ed50c3d8962690513720a76d4ec38e2a565956cd/erpnext/accounts/general_ledger.py#L705-L750)可交换借贷并保留反向分录，行为与配置有关。 | 一笔流水可核多单，分配总额不得超过余量；解除错误匹配不等于删除业务凭证。本插件已记账凭证只增更正记录，不沿用 ERP 的可选政策、全套工作流或自动回写外部数据。 |
| **GnuCash 5.12**（2025-06-30，`eeedd7bf`，[整体许可 GPL v2 或 v3，细见文件声明](https://github.com/Gnucash/gnucash/blob/eeedd7bfcb62ddefb4c45f140aa4760496ea7863/LICENSE#L1-L29)） | [Transaction 与 Split](https://github.com/Gnucash/gnucash/blob/eeedd7bfcb62ddefb4c45f140aa4760496ea7863/libgnucash/engine/Transaction.h#L27-L51)表达一笔经济业务的多条分录；[导入匹配器](https://github.com/Gnucash/gnucash/blob/eeedd7bfcb62ddefb4c45f140aa4760496ea7863/gnucash/import-export/import-backend.cpp#L562-L665)使用金额/日期等比较候选。 | 一借多贷/多借一贷是常态；按人工指定的范围显示可选单据，不能拿“日期+金额相同”直接核销，更不允许自动生成差额行。 |

## 独立交叉检验

- **对账不等于记账**：同一结算凭证有两次到账，就将银行交易与应收往来分两次分配；一笔确认收入加两笔结算，不能有三笔收入。多对多分配在事务中检查双方剩余额。
- **平衡不等于正确**：将客户借款误记收入也可能借贷平衡。以原始证据、业务发生日与会计判断来审核分类，不把校验绿灯当作质控。
- **凭证分录是权威**：同一套已记账分录派生账簿和报表，余额表是时点、利润表是期间；显示报表快照时保留可用的追溯版本。年中接账缺去年数据不能编造比较数。
- **隔离不等于多一个筛选控件**：借 Frappe 的一库一公司，但还要在宿主能力、原件、缓存、导出、备份及恢复上逐项锁到同一本账；通用搜索与同步不应先拿到所有客户材料。

若实现阶段考虑实际引入库，另行评估维护状态、依赖、商用分发条件与供应链风险；保留固定版本和来源。
