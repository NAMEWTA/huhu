# 06 在桌面与 Web 显示插件意图和运行结果

**规格与父项**　承担 P12、P13、P20–P24、P26 的工作台展示与操作、P27–P31、P38 的正式 UI。用户要求详情保持同一个开关，能解释实际运行情况，普通安装与「安装后启用」可区分。[NAMEWTA/huhu #25 · 【插件管理】功能插件按 manifest 声明默认启停，缺省关闭；按 Vault 保留选择并在各入口生效](../source/issue-25.md) · [工作台契约](../spec.md#关闭后的各入口与-ui)

**共享上下文**　D05–D08。Engine 提供权威的 `plugins.list` 与偏好状态，工作台只按现有调用方权限提交管理意图。[投影](../design.md#数据) · [事务形状](../design.md#管理能力的事务形状) · [T3 设计系统](../../../../../notes/context/design-system.md)

**交付**　桌面、Web 用户能发现已关闭的功能，在详情中看清默认、选择来源、实际状态和阻塞原因，并能开启、重试、恢复默认、明确确认依赖与外部内容。切换、取消和失败后的最终界面与 Engine 一致。

**直接依赖**

- [03 管理投影与依赖](03-management-projection-and-dependencies.md) 的 `plugins.list`、`plugins.preferences.status`、`plugins.setEnabled`、`plugins.resetToDefault`、确认诊断、pending 贡献过滤及已切换字段的消费者。
- [04 安装与信任](04-external-install-and-trust.md) 的 `plugins.inspect/install`、`enable: true`、工作台可读摘要、重新授信与安装结果。
- [05 交互原型](05-plugin-center-prototype.md) 的可恢复原型与整目录指纹、用户对该指纹和场景的明确确认，以及每个页面/状态的源码定位。确认记录和指纹都核实后方可实施本票。

**边界**　03 的机械切换交接后，本票独占 `packages/workbench/src/plugins/PluginCenterModule.tsx`、`DiscoverPanel.tsx`、相应局部样式和 `i18n/zh-CN.ts` 的插件文案区、对应组件单测。使用共享工作台、现有组件和宿主接口。`ContributionRegistry/PluginFilter` 的待加载决策归 03，Playwright 文件及统一夹具归 07。本票将可执行的 UI 步骤、选择器和用例名交 07。

**体验依据**　未来的 `prototype-review.md` 须载明固定版本与指纹、列表/详情、双向确认、安装与重新信任等场景对应的 HTML 选择器、样式与事件处理位置。先打开各场景、核对实际文件 SHA-256，再对照实现。当前的需求文字和 D08 供原型制作使用。取得确认的范围见 [05 的验收](05-plugin-center-prototype.md#验收)。

**当前代码指针**　`PluginCenterModule.toggle/setEnabled` 与已有停用确认、详情 `ChoiceSwitch` 是首选落点。`DiscoverPanel.inspect/install` 已有来源和权限摘要，`useCapability` 与 Engine 客户端管理状态刷新。`apps/web/src/main.tsx` 直接挂载桌面复用的 `WorkbenchApp`。[插件中心](../../../../../../../../packages/workbench/src/plugins/PluginCenterModule.tsx) · [发现页](../../../../../../../../packages/workbench/src/plugins/DiscoverPanel.tsx) · [工作台词条](../../../../../../../../packages/workbench/src/i18n/zh-CN.ts) · [现有 Web 入口](../../../../../../../../apps/web/src/main.tsx)

## 实施要点

1. 先执行 `zh-modern-web-guidance` 的 `search` 与 `retrieve`，按 Electron 实际 Chromium 和 Web 目标核对交互。沿用 `SlideDrawer`、`DataTable`、`<820px` 窄屏、`data-control-toolbar`、三档 `appearance.density` 和 CSS `@layer`。按 05 的真实控件与焦点路径实施，桌面能力经 `window.huhuHost`，共享代码使用现有宿主接口。[前端指南](../../../../../../../skills/zh-modern-web-guidance/SKILL.md)
2. 详情开关只绑定 `desiredEnabled`。并列展示清单默认、来源、`runtimeState/reasonCode`、`missingOrDisabledDeps`，包括已选但失败、等待按需、清理未确认与只读。提供恢复默认、失败重试/关闭和偏好格式说明。加载、列表、固定卡片和全关恢复按 05 的同状态定位验证。
3. 启用、停用或重置前后以 Engine 当前集合为准。`INVALID_INPUT` 的 `details.alsoEnabled` 供逐项确认，已存在的停用确认须提交 `alsoDisabled`。取消不发写入。失配、写失败或结果不明后重读列表和偏好状态。成功写意图但激活失败时保留开启显示。
4. 安装页展示普通安装预期值、权限和是否选择「安装后启用」。仅明确选择时携带 `enable: true`。当行给出 `untrusted/hash-mismatch`，展示当前内容摘要与权限，确认后用 `trustContent` 授权。摘要过期要求重新核对。保留按钮忙碌、焦点返回和错误反馈。

## 验收

- [ ] P12、P13、P28 在默认开/关、用户同值覆盖、缺依赖、待激活、启动失败与只读场景逐项对照 Engine 投影。依赖阻塞时意图开关保持开启，用户可直接关闭。
- [ ] P20、P29 在两个客户端分别执行重置、取消、确认依赖、重复操作和失败重读。核对发送的精确集合、实际 Vault 意图及两个详情的最终状态，禁止仅靠本地乐观值报告成功。
- [ ] P21–P24、P26 从发现页安装默认关的包、显式选择启用、取消重新信任、提交过期摘要、修正后重试。页面区分安装失败与「已安装但未运行」。
- [ ] P27、P30、P31、P38 与 05 的同主题、密度和视口逐页对应。桌面/Web 延迟列表时保持宿主管理与加载占位，停用旧页面、固定卡片及全关后重新启用均可操作。

## 验证入口

可新增 `packages/workbench/test/plugin-center.test.tsx` 走管理交互，以 `pnpm exec vitest run packages/workbench/test/plugin-center.test.tsx` 定向执行。如拆出发现页组件用例，每次只跑其中一个文件。07 收到具体用例名后编写或更新 Playwright。Lead 在 Linux 串行跑真实桌面与 Web、截取同条件页面，与用户已确认原型逐页并排核对。实施者不运行 E2E 或截图验收。[仓库约定](../../../../../../../../AGENTS.md)
