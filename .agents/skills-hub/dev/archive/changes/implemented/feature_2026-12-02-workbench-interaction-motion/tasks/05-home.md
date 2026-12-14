# 首页卡片参数与布局草稿

对应请求 12、14。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/05-home.md)

**交付行为**　目录卡片的另一面展示来源、推荐尺寸和可用性，操作焦点稳定。单列编辑布局允许长按、键盘与显式上/下移，预览让位，保存后按实例 ID 回读顺序。

**直接依赖**　无。

**代码入口与归属**　packages/workbench/src/home/Dashboard.tsx、DashboardGrid.tsx、DashboardCatalog.tsx、dashboard-layout.ts、useDashboard.ts。保留网格尺寸、碰撞规则和草稿所有者。长按排序以 `packages/ui` 原语交付，供 SSH、Ledger、档案与 Tasks 调用。

**界面依据**　[首页原型](../prototype/dashboard.js) 中 initBoard / bindGrip / moveWidget。可见行为以用户实际确认的候选版本为准。

**验收路径**　长按前滑动、拖动中 Esc、pointercancel 均回位。真实拖动与键盘得到同一顺序。取消恢复。保存失败再试只提交当前草稿，重开能恢复相同实例。翻卡中途反转以及插件不可用时仍可读参数。

**生产验证入口**　tests/e2e/workflows/dashboard-appearance-package.spec.ts 及现有布局规则定向单测。
