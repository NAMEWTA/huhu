# 决策及复用

1. 先查 HUHU。books.create 已有 firstAccount.type，accounts.create、accounts.update 已有期初与币种校验。总览与账户页共用一个资金账户编辑器，版本号取打开时的账本快照。继续使用 LedgerNavigation、PageLayout、Card、Dialog、Disclosure、表格及已有高密度趋势。表单打开不写，保存只发一次。交易金额仍取引擎的最小单位字符串。
2. 本地 temp/sources 没有更合适的账本。既有来源 [HomiBook 固定版](https://github.com/saaangxy/HomiBook/tree/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages) 的多账本、报表及导入仍可达。现有 React、Lucide、ECharts 满足要求，不引入运行依赖。
3. 对照 [Actual 建账](https://github.com/actualbudget/actual/blob/1713f9c78cce7164ad62bca3904442d73d54363f/packages/docs/docs/getting-started/starting-fresh.md) 与 [账户行](https://github.com/actualbudget/actual/blob/1713f9c78cce7164ad62bca3904442d73d54363f/packages/desktop-client/src/components/sidebar/AccountRow.tsx)，同一套收支中按资金来源区分账户，金额随行可读。保留 HUHU 导航，不复制外部侧栏、同步或预算规则。参考 [Datawrapper 的分类比较建议](https://www.datawrapper.de/blog/pie-charts)，单值用文字，多值用共同比例尺，详细图仍在报表。
4. 区别当前余额和所选月。余额包括归档账户，按币种分别合计，不与含贷款的资产负债表混用。总览卡片中「本月汇总」控制金额与后续分析可见性。金额行、账户与流水三者都按偏好排，分析随汇总可见，排在日常操作之后。无需重写原偏好。
5. 遵循 Modern Web Guidance 的响应布局、卡片、表单、可访问性与内容降噪指引。按账本容器宽度换列，逻辑尺寸，单一可聚焦行，焦点与按压沿用共享控件。颜色以外同时给出标签、正负、币种。沿用设计系统层和字体，Web 采用 Baseline Widely available。
6. 保留旧数据和有效操作，直接删除替换掉的展示路径。无需迁移、别名或双写。
