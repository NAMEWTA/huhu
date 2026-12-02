# 可跳过的初次使用导览

对应请求 10。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/06-tour.md)

**交付行为**　在启动页和工作台帮助提供同一份三页导览。横向整页吸附，圆点跟随当前滚动，落位再播报。可随时退出并继续原来的打开／创建 Vault 动作。

**直接依赖**　[01 工作台外壳](01-shell.md) 提供的抽屉帮助入口。启动页和抽屉共用导览内容，各自恢复触发焦点。

**代码入口与归属**　packages/workbench/src/launch/LaunchPage.tsx、packages/workbench/src/shell/WindowTitleBar.tsx 或同层帮助入口。Web 邀请有独立进入条件。

**界面依据**　[导览原型](../prototype/setup.js) 中 tour / seek / settle。可见行为以用户实际确认的候选版本为准。

**验收路径**　手势、方向键、圆点、跳过、完成逐一走通。改变窗口宽度保持当前页。模拟滚动事件支持不足与减少动效。退出返回原入口，示例/新建/导入路径可达。

**生产验证入口**　tests/e2e/shell.spec.ts、tests/e2e/workflows/web-share.spec.ts 的真实启动入口。
