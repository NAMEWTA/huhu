# 05 保险箱改密双框校验、移除 legacyRing、安全对象 GC 与代次清敏

规格：[spec.md](../spec.md) 第二节安全格式边界、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第一节 B3/B4 与第二节第 9 条、[decisions.md](../decisions.md) D-02（K03/M02/F31）。
共享上下文：[plan.md](../plan.md) 共享上下文（零兼容直替，严禁误删安全复核或当空库初始化损坏数据）。
影响关系：修复改主密码无二次确认缺陷，按零兼容原则同批移除 `legacyRing` 与旧格式测试，补齐安全对象回收与 `safe.entries.summaryList` 摘要检索、`safe.lock` UI 命令注册及锁后代次清敏；保持个人保险箱与模块运行凭据严格独立。
交付：修改主密码强制双框一致与强度提示；条目密码编辑接入 `<PasswordInput>`（显隐+高熵生成，不跳过重授）；桌面保留 30s 串行防误清倒计时、Web 如实标注并提供手动清空且拒绝权限不报假成功；移除 `legacyRing` 读取器与旧测，遇旧文件/混合代/清单损坏显式拒绝读取不初始化；安全回收确认无引用的孤儿 `.bin`；新增 `safe.entries.summaryList`（保留按账号/标签/备注检索）与 UI 全局 `safe.lock` 命令；锁定时先同步清敏 DOM 再扣锁，按实例代次丢弃晚到详情响应。
直接依赖：[03](03-shared-ui-primitives-and-css-baseline.md) 的 `<PasswordInput>` 与 `<ConfirmDialog>` 共享原语。
边界：唯一写入者覆盖 `plugins/safe/**`；**高危红线（K03）**：① **绝对严禁删除或削弱 `plugins/safe/src/engine/index.ts:138-151` 的访问判定与 reveal 前后风险复核**；② GC 严禁触碰当前清单、在途发布、导出快照与 `sync.ts:657-661` 本地留存引用的对象，归属不明一律保留；③ 不在此票拆解 `PersonalWorkspace.tsx` 巨石（归 `21`）。
体验依据（UI 交互参考）：离线原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`（`views-business.js` `renderSafeView`、`app.js` `lockSafeSync` / `safe-*`）。
当前代码指针：`plugins/safe/src/ui/SafeSettingsPage.tsx:38-53,76-105`、`plugins/safe/src/ui/SafeModule.tsx:89-94,246-248`、`plugins/safe/src/ui/EntryEditor.tsx:453-474`、`plugins/safe/src/ui/index.tsx`、`plugins/safe/src/engine/store.ts:218-239,417-475`、`plugins/safe/src/engine/index.ts:138-151,724-739`、`plugins/safe/huhu-plugin.json:16,21`、`plugins/safe/test/safe.test.ts:204`；实施前复核行号。

## 实施要点
- `UnlockScreen` 仅在认证真正成功后清空输入；锁定时**先同步卸载/清空一切明文 DOM 与内存，递增实例代次**，再执行视觉锁定过渡，拦截并丢弃任何旧代次晚到响应。
- 移除 `legacyRing` 时同步更新文档与测试，新增显式拒绝用例覆盖：仅有旧环文件、新旧混合代、清单损坏均返回明确拒绝错误且磁盘原文件字节不变。
- `safe.entries.summaryList` 严禁返回密码明文，同时保留原有搜索字段（标题、账号、标签、备注）等价体验；`SafeModule.tsx:89-94` 仅保留解锁态断流兜底且只失效 `safe.status`。

## 验收
- [ ] 改主密码两次输入不一致或强度不达标时阻止提交并展示清晰提示，一致时正常更新；`<PasswordInput>` 支持显隐与高熵生成且保留留存/设置/清空语义；由 `plugins/safe` 单测与拟新增 E2E spec 验证。
- [ ] 桌面端复制密码启动 30s 串行定时清空，连续复制不同文本后旧定时器绝不误清最新剪贴板；Web 端剪贴板拒权时不给虚假成功并提供手动清空按钮；读屏文本不含明文；由单测验证。
- [ ] `legacyRing` 代码与旧解锁测试已彻底删除；仅有旧文件、混合代、清单损坏三种输入均显式拒绝读取且原文件零变更；`index.ts:138-151` 访问与 reveal 风险复核全量保留并有回归单测；由 `plugins/safe/test/safe.test.ts` 验证。
- [ ] 发布新清单后仅回收确证无引用的孤儿 `.bin`，在途发布、导出快照与同步留存引用的 `.bin` 零误删；锁定后晚到详情响应按代次丢弃不复现明文；全局命令面板可调用 `safe.lock`；由单测验证。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run plugins/safe/test/<测试文件>`；提交对应 Playwright spec 名单交 Lead 串行执行。
