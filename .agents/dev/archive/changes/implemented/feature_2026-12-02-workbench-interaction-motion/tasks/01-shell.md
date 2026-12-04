# 工作台导航、图标与搜索

对应请求 03、04、06、08。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/01-shell.md)

**交付行为**　功能栏点击从实际图标中心展开，顶部已打开的功能用 200ms 双层交叉渐变。工作台导航抽屉靠左。独立的宿主菜单项调用现有 appMenu。顶栏图标和 Mod+K 共用查询、选择和结果跳转。

**直接依赖**　无。

**代码入口与归属**　packages/workbench/src/shell/AppShell.tsx、WindowTitleBar.tsx、AppMenuButton.tsx。command-palette/CommandPalette.tsx。packages/ui/src/components/motion.tsx。共享时长仍由 UI 包维护。同级渐变与侧边抽屉导出为 UI 包原语，08–10 与 tasks-nexttodo 04 直接调用（[B1](../../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b1)）。

**界面依据**　[外壳与搜索](../prototype/workbench.js) 中 go / swap / drawer / openSearch。可见行为以用户实际确认的候选版本为准。

**验收路径**　快速依次打开首页、知识库、邮件，立即返回。转场只保留最后意图，输入焦点可达。检查不同图标的起点。键盘搜索中输入中文，晚到结果忽略。打开命中项、关闭标签、桌面原生菜单和 Web 搜索分别成功。

**生产验证入口**　tests/e2e/shell.spec.ts、tests/e2e/workflows/web-share.spec.ts。同时检查 Notes 编辑态 Mod+K。
