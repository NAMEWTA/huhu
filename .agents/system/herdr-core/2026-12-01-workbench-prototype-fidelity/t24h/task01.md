# 独立只读代码与原型审查派工单

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity
- terminal_address — t24h
- 角色 — 独立审查者（只读，禁止修改仓库源码或运行构建/测试）
- 审查范围 — `git diff 1bef926b..0596dcd6`（主检出 `/home/wta/projects/huhu`，`main` 分支）
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24h/report01.md

## 审查目标

对本轮四项 Change 的整合交付（`1bef926b..0596dcd6`）执行独立只读审查：
1. `2026-11-30-workbench-ux-repair`（日历弹层与表单规范化、Dashboard 卡片铺满、Settings 全宽滚动、Ledger 9 图标与总览、Tasks/Inbox/Automations/Mail/Gateway/Discover）
2. `2026-11-30-issue-19-homecli`（默认直连宿主机全局 `herdr-core` 且共享所有权不关停宿主 Core、侧栏 Spaces/仅存活 Agents/无死进程项、去除分栏箭头、Codex 启动菜单原生单选修复、右侧 Orca 风格按 Space 切换的会话历史含 `claude`/`codex`/`pi`/`agy`、Ctrl+K 捕获修复）
3. `2026-11-30-issue-20-ssh-workbench`（按 `#20` 原型重构主机目录侧栏、HostOverview 含路由链与 ProxyCommand 提示、双栏 HostEditor、分栏终端+右侧文件/隧道抽屉、统一设置与 Authorizations）
4. `2026-11-29-issue-18-knowledge-memory`（按 `#18` 原型重构知识库顶栏下划线页签、Wiki 首页/分组目录/构建状态/页面、Memory 单行筛选栏/表格/详情抽屉/审核队列/检索/来源/核心/Skills/Agent 接入/遗忘、`wiki.activity` 桌面只读、`catalog.observe` 并发重试）

## 重点检查维度

1. **真实缺陷与边界条件**：状态竞态、空指针、错误吞没、事件监听泄漏、快捷键误截获、输入校验漏洞、共享 `herdr-core` 生命周期是否绝对不会在 Huhu 退出/卸载时误杀宿主 Core、`agy` 历史只读读取与恢复命令参数是否安全无注入、`wiki.activity` 是否严格桌面只读不暴露到 MCP/CLI。
2. **未发布阶段不留兼容层（AGENTS.md）**：是否存在残留的旧 UI 组件、未删除的死代码、过渡开关或兼容别名。
3. **规格与用户批注核对**：对照 `/home/wta/projects/huhu/temp/md.md` 中的用户批注及 `/home/wta/projects/huhu/temp/dev/2026-12-01-visual-audit/after/` 实机截图，指出任何遗漏或高风险问题。

## 严格约束

- **只读审查**：不得编辑仓库内任何代码/测试/配置文件，只写回执文件 `t24h/report01.md`。
- **不得运行构建、单测、E2E 或启动 Electron**（Lead 已完成全量 282 文件单测与 4 批 Linux E2E 验收）。
- 回执必须区分「**必须修复（阻塞/真实缺陷）**」、「**建议改进（非阻塞）**」与「**已核验无问题项**」，每条发现必须附精确 `文件:行号` 证据与复现/触发路径。
