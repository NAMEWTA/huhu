# 02 界面密度设置与设置组

**写者与检出** · B / W2，`wave-t3-settings`，`t3/settings`。按 [01 的接口约定](../plan.md#接口约定) 可并行开工。01 的实际共享变量只阻塞整合联验。基线 `28868215`。

**交付** · 用户可选择默认、紧凑或触摸并持久保存。系统设置与插件设置采用共享分组和设置行。快捷键、关于、智能体及 SSH 设置按 D5 换图。承接 D1、D5、D6 和 [A01](../spec.md#a01)、[A02](../spec.md#a02)、[A03](../spec.md#a03)、[A04](../spec.md#a04)、[A05](../spec.md#a05)、[A06](../spec.md#a06)。设置侧栏抽屉由 04 提供，继续使用原设置导航贡献。

## 写入与清理

- 独占 `packages/workbench/src/settings/**` 及 `src/i18n/zh-CN.ts` 的密度文案。新增 `packages/ui/src/components/SettingsGroup.tsx`（含 SettingsRow）与 `styles/components/settings.css`。由本票登记 `packages/ui/src/{index.ts,styles/index.css}`，只清理 `styles/components/core.css` 中旧设置组/行规则。外观旧布局和根紧凑覆盖按 [文件交接](../plan.md#文件归属与交接) 与 04 分时处理。
- 持久化的必要最小范围为 `packages/contracts/src/settings.ts`、`packages/ui/src/theme.ts` 及同契约测试。若原有 workbench 验证路径需要修改，仅限 `packages/kernel/src/capabilities/system.ts` 的设置解析。不得扩大外部调用的公开字段、权限或审批行为。
- 从全部设置贡献向下接入实际页面。已确认涉及 `plugins/{automations,homecli,safe,ssh,versioning}/src/ui/index.tsx` 的设置贡献及各自设置页。查 `homecli/src/ui/{HomecliSettingsPage,AgentEnvironmentSettings,TerminalPreferences}.tsx`、`ssh/src/ui/{SshSettingsPage,SshStartupSettings,SshVaultSettings,TerminalHighlightSettings,SshSharedTools}.tsx`、`safe/src/ui/SafeSettingsPage.tsx`、`versioning/src/ui/sync/SyncSettingsPage.tsx` 与自动化设置入口和 `AutomaticRunControl.tsx`。未注册的业务表单不套用设置组。避开 03、05、06 的运行、会话、表格和权限动作。
- 同批删「紧凑显示」密度开关、旧两档编码 `comfortable`、旧文案及测试断言、被替换的 CSS 和调用。仍在其他偏好消费的 ChoiceSwitch 保留。现有 `appearance.density` 保存新枚举，未知值采用新默认。无旧键迁移、别名或双写。

## 原型与代码起点

[用户确认的 task05](../prototype-review.md#用户确认结论)。目标态 [views.js](../prototype/views.js) 的 `settingsView`、`densitySelector`、`settingsNavigation`，[scenes.css](../prototype/scenes.css) 的 `.setting-group`、`@container setting`，[app.js](../prototype/app.js) 的 `saveDensity`。原型「当前 huhu」保留旧控件用于对照。

- [AppearancePage](../../../../../../../../packages/workbench/src/settings/AppearancePage.tsx#L88) 当前为 ChoiceSwitch。重置约在 129 行。[SettingsModule 更新](../../../../../../../../packages/workbench/src/settings/SettingsModule.tsx#L45) 以成功响应更新 AppearanceController。
- [settings.ts](../../../../../../../../packages/contracts/src/settings.ts#L13) 处理解析与默认，[theme.ts](../../../../../../../../packages/ui/src/theme.ts#L28) 正规化并在 52–61 行写根属性，[AppearanceController](../../../../../../../../packages/ui/src/theme.ts#L80) 负责缓存与订阅，[settings.update](../../../../../../../../packages/kernel/src/capabilities/system.ts#L634) 保存 Vault 设置。
- 图标来自 [system-pages](../../../../../../../../packages/workbench/src/settings/system-pages.tsx#L13)、[homecli 贡献](../../../../../../../../plugins/homecli/src/ui/index.tsx#L24)、[SSH 贡献](../../../../../../../../plugins/ssh/src/ui/index.tsx#L23)。旧布局见 [core.css](../../../../../../../../packages/ui/src/styles/components/core.css#L907) 与 [shell.css](../../../../../../../../packages/workbench/src/shell/shell.css#L2328)。

## 验收

- [ ] 逐个选择三档，对应根属性 `default|compact|touch`。同 Vault 重开保留，切 Vault 各自读回，重置为默认。保存失败还原选项和根属性，保留焦点并显示原因，重试成功后才应用持久值。快速切换时旧响应不能覆盖新选择。桌面与共享 Web 使用同一状态。
- [ ] 四主题明暗组外角均 12px，行直角。组标题距组 10px、组间 32px、标题说明 4px、行上下 12px、左右 12／16px。固定字号跨过实际容器 32rem 验证纵排与左右列，列间 32px，控件起点一致。390px 最大字号可完整操作。
- [ ] 设置页实际显示 Keyboard、Info、Bot、Settings2，注册 ID、顺序、启停和功能栏图标保持。同一组按 Tab 和方向键单选可用。全部注册设置页核对原保存、校验和权限行为。

## 验证入口与风险

- 实施者逐个加锁跑 `pnpm exec vitest run packages/ui/test/theme.test.ts`、`packages/kernel/test/notifications.test.ts`。拟新增 `packages/workbench/test/appearance-density.test.tsx` 验证保存失败与竞态。
- Lead 跑拟新增 `tests/e2e/workflows/t3-ui-02-appearance.spec.ts`，用例「T3 外观三档密度重开、换 Vault 与失败回退」「T3 四主题设置组 12px 与 32rem 断点」。回归 [workbench-baseline.spec.ts](../../../../../../../../tests/e2e/workflows/workbench-baseline.spec.ts#L557) 的「UX17 外观按工作区重排四套主题，窄窗切换并重开保留」。
- 风险是首屏缓存与 Vault 回执顺序、模块仍引用旧选择器和跨票文件重叠。按 [共享契约与文件交接](../plan.md#接口约定) 逐项核对，保全 Vault 文件与宿主权限。
