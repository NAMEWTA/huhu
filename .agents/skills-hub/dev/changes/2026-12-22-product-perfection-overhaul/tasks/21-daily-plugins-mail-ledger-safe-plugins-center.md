# 21 邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解

规格：[spec.md](../spec.md) 第一、二节（K06）、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第二节第 7–9 条、[motion-and-microinteractions.md](../motion-and-microinteractions.md) 第三节 02/04/05/06/10、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第四节（F53 精确 LF）。
共享上下文：[plan.md](../plan.md) 共享上下文（严守 K06 插件中心 `desiredEnabled` 开关语义：仅保存失败才回退，已保存但启动失败保持打开+重试启动，未知先重读）。
影响关系：完成日常四大高频界面（Mail / Ledger / Safe / PluginCenter）的视觉统一、事件驱动去轮询、K06 插件中心四维状态收口及 4 个 >950 LF（含关联大文件）拆解；与 `19`/`20`/`22` 文件写入边界互不冲突。
交付：
1. **插件中心（`PluginCenterModule` · K06）**：单标题头、`KeyValueGrid`、接入裁剪版 `stretch-switch`（44px 触控命中不动），严格对齐 `desiredEnabled` 语义——**仅当保存 `desiredEnabled` 失败时回退开关；若启用选择已保存但运行启动失败，开关保持打开状态并清晰显示错误与“重试启动”按钮；结果未知先重读状态**；清晰呈现并操作四维正交状态（已启用未运行 / 运行未开放 / 开放未授权 / 外部插件摘要变化需重新信任）。
2. **邮件（`plugins/mail`）**：阅读/搜索态 1.5s 轮询（`MailModule.tsx:324-336`）改为引擎事件驱动+断流兜底，30s 相对时间时钟下沉至局部叶组件；修复 `MailComposer` 每键重注册离开守卫；调优 280px 折叠门槛、白名单保留安全表格属性（`colspan`/`rowspan`/`dir`）、不过度折叠 `<blockquote>`；协调邮件内搜 `/` 与 `Ctrl+Shift+F`（与全局 `Mod+K` 局部让位对齐）；按所有权拆解 `MailModule.tsx`(1,804)、`message-cache.ts`(1,345)、`mail.css`(995) 与 `MailComposer.tsx`(820)。
3. **账本（`plugins/ledger`）**：收拢双层顶栏、统一 `tabular-nums` 金额排版与 `<progress>`/`<Field>`（移除自造 `LedgerField`）、合并空卡片为轻指引条；修复报表 Y 轴浮点精度与跨币种单位；健康评分支持自定义分类映射；导入向导表格虚拟化 + `Set` O(1) 选中；ECharts `option`/`onEvents` memo 化；清除渲染期 `setState`、重复预算查询、错域 feedback 与宽泛 `ledger.*` 失效；拆解 `Records.tsx`(837)、`Budgets.tsx`(645) 与 `ledger.css`(637)。
4. **保险箱（`plugins/safe`）**：统一 `safe-*` 类名清理历史混杂类；接入 `hinge-lock`（保持先同步清敏再扣锁）与 `copy-roll`；拆解 `PersonalWorkspace.tsx`(951)。
直接依赖：[04](04-mail-richtext-oversized-and-outbox-recovery.md) 的 Mail 修复；[05](05-safe-master-pw-gc-and-legacy-removal.md) 的 Safe 修复；[08](08-ledger-cross-page-undo-and-q8a-derived-index.md) 的 Ledger 跨页撤销与 Q8-A 索引；[11](11-builtin-plugin-registry-and-format-baseline.md) 的 120 列基线；[15](15-design-system-v2-themes-and-typography.md) 的 Design System v2；[18](18-command-palette-q2a-dynamic-island-and-motion.md) 的微动效原语。**体验放行前提**：须待用户最终确认本 Change 与固定原型版本。
边界：唯一写入者覆盖 `packages/workbench/src/plugins/PluginCenterModule.tsx`、`plugins/mail/**`、`plugins/ledger/**`、`plugins/safe/src/ui/**`；严禁破坏 `04`/`05`/`08` 已建立的任何安全/回执不变量。
体验依据：离线确认原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`——Plugins K06（`views-business.js` `renderPluginsView`、`app.js` `plugin-toggle`）、Ledger/Safe/Mail（`views-business.js` / `views-ops.js`），已验截图 `06`（见 [prototype-review.md](../prototype-review.md)）。
当前代码指针：`packages/workbench/src/plugins/PluginCenterModule.tsx:157-168,194-215,339-342,473`、`plugins/mail/src/ui/{MailModule.tsx:324-336,785-794,MailComposer.tsx,mail.css}`、`plugins/mail/src/engine/message-cache.ts`、`plugins/ledger/src/ui/{Records.tsx,Budgets.tsx,ledger.css}`、`plugins/safe/src/ui/PersonalWorkspace.tsx`。

## 实施要点
- `PluginCenterModule` 必须分别覆测 4 条独立状态链：① 保存 `desiredEnabled` 失败→开关回退；② 保存成功但启动失败→开关保持 ON + 错标 + 重试启动成功；③ 结果未知→先重读核实；④ 外部插件包摘要变化→未重信前拦截启动、核对重信后独立进程启动。
- Mail 去除 1.5s 轮询后须通过 E3 空闲核验确认无活跃任务 60s 内零多余轮询，同时保留断流事件补偿不漏新信。

## 验收
- [ ] `PluginCenterModule` 完整通过 K06 四条开关与四维状态（启用/运行/开放/授权/摘要重信）单测与拟新增 Playwright spec。
- [ ] Mail 事件化同步（去 1.5s 轮询与局部 30s 时钟）、安全表格属性与 `/` / `Ctrl+Shift+F` 内搜通过单测；Ledger 报表精度、导入表格虚拟化、ECharts memo 与 `sliding-number` 余额联动通过单测；Safe 统一 `safe-*` 类与 `hinge-lock` 先清敏顺序通过单测。
- [ ] 本票 4 个 >950 LF 文件（`MailModule.tsx`、`message-cache.ts`、`mail.css`、`PersonalWorkspace.tsx`）及关联大文件（`MailComposer.tsx`、`Records.tsx`、`Budgets.tsx`、`ledger.css`）拆解完成，原有与新增单测全绿。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run` 覆盖 `packages/workbench/test/` 与 `plugins/{mail,ledger,safe}/test/`；提交 Playwright spec 名单交 Lead 串行执行。
