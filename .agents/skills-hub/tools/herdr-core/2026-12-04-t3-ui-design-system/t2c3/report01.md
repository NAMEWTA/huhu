# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c3
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c3/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c3/report01.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/02-appearance-settings.md
- 执行结果 — done

## 成果与运行指针

- `t3/settings` 提交 `43133f598cf9cf1961373dffdc2d3c4fa6251216`，基线 `28868215`，工作树干净。`git show --stat 43133f598cf9cf1961373dffdc2d3c4fa6251216` 列出本票 43 个文件。
- 三档密度和 Vault 回执。`packages/contracts/src/settings.ts:7` 与 `packages/ui/src/theme.ts:34` 共享 `default|compact|touch` 枚举和默认值。`packages/workbench/src/settings/AppearancePage.tsx:88` 提供原生单选和恢复默认外观。`packages/workbench/src/settings/SettingsModule.tsx:78` 按连接串行持久化，成功回执应用根属性，失败回到最近一次已保存的值并就近说明原因。`packages/ui/src/theme.ts:118` 绑定活跃 Vault，离开设置页后仍应用同 Vault 的成功回执。旧开关、旧编码和相关断言已替换。
- 共享设置布局。`packages/ui/src/components/SettingsGroup.tsx` 与 `packages/ui/src/styles/components/settings.css` 提供固定 12px 组外角、直角行、10px 标题距、4px 标题说明距、32px 组距以及 12／16px 行留白。在组容器达到 32rem 后使用等宽列和 32px 列距。系统设置位于 `packages/workbench/src/settings/`，插件接入位于 Automations、Homecli、Safe、SSH 和 Versioning 的设置页。外观按确认原型分组，主题预览卡和字号滑杆按 Lead 确认及 UX17 保留。
- D5 图标与注册。`packages/workbench/src/settings/system-pages.tsx:19` 使用 Keyboard 和 Info，`plugins/homecli/src/ui/index.tsx:24` 使用 Bot，`plugins/ssh/src/ui/index.tsx:23` 使用 Settings2。各设置页继续使用原注册 ID、顺序、可见性判定和保存入口。
- Lead 追加的文件交接。`apps/desktop/src/renderer/workbench.tsx:306` 的初始外观读取绑定当前连接，切库时取消旧读取，迟到的初始值也不能覆盖当前连接中已应用的更新。`shell.css` 清理原 36rem 外观行覆盖和旧 compact 根覆盖。`workbench-tools.css` 删除失效的 `.homecli-settings > .hu-settings-section`。`versioning.css` 设置同步表单组距为 32px，并保留 UX15 的 46rem 宽屏双列。
- 原布局类的现有调用。`.hu-settings-section` 仍承载能力网关的令牌表单、SSH 授权页的公共工具面板，以及 Homecli 的机器管理与 Core 运行时状态。`.hu-setting-row` 仍承载 SSH SudoFiles 的本地和远端文件选择。
- 原型 40 文件的复算指纹为 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877`，与确认版本一致。设置布局采用 T3 的组与行结构，原生单选、容器断点与焦点样式参考 Modern Web Guidance，并按 Electron 44.9.1 所带 Chromium 152 及 Web Baseline Widely available 核对。 [T3 设置组](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/settings/SettingsGroup.tsx#L14-L28) · [T3 设置行](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/settings/settingsLayout.tsx#L523-L569)

### 已运行的验证

以下单测逐文件使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`，共 63 项通过。

- `packages/ui/test/theme.test.ts` — 44 项通过，覆盖外观正规化与根属性。
- `packages/kernel/test/notifications.test.ts` — 7 项通过，覆盖真实设置能力和 Vault 文件持久化。
- `packages/workbench/test/appearance-density.test.tsx` — 5 项通过，覆盖失败回退和重试、快速改选、最后一次失败后的回退、切 Vault 的迟到写回、离开设置页后同 Vault 的成功回执。测试在最终提交后复跑。
- `apps/desktop/test/settings-pages.test.ts` — 7 项通过，覆盖设置页注册和可见性。
- UI、Workbench、Desktop 三个单包类型检查各自加锁，以 `pnpm exec tsc --noEmit -p <临时配置>` 通过。临时配置沿用各包 tsconfig，解析本检出的 Node 类型及主检出已有的同源 Cordis／Cosmokit 声明。
- 改动 TypeScript 文件执行 `pnpm exec oxlint -c oxlint.json <改动文件>` 通过。`git diff --check 28868215..HEAD` 通过。

## 未运行的验证

- Lead 运行 `tests/e2e/workflows/t3-ui-02-appearance.spec.ts` 的「T3 外观三档密度重开、换 Vault 与失败回退」和「T3 四主题设置组 12px 与 32rem 断点」。第二项覆盖桌面与共享 Web、D5 图标、固定窗口内改变组宽度，以及 390px／18px 下的密度操作与触摸高度。
- Lead 运行 `tests/e2e/workflows/workbench-baseline.spec.ts` 的「UX17 外观按工作区重排四套主题，窄窗切换并重开保留」和「UX15 同步表单按容器重排，保存后从原计划继续管理」。
- 真实应用截图对照、四主题视觉矩阵、全量单测及 E2E、全仓检查、构建和打包按整合验收安排执行。

## 阻碍与接续

- 实现与定向验证已交回。纳入 01 的共享控件尺寸和 04 的设置导航后，按上列用例验证组合结果。`shell.css` 的两处外观修改已提交，交由 Lead 按文件归属合并。

## Lead 验收

- 2026-12-05 Lead 审阅 `43133f59` 通过，manifest 记 `done`。业务验收见 [evidences/02-appearance-settings.md](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidences/02-appearance-settings.md)。
- 后续：B 检出无后续票，回收 `t2c3`；检出 `wave-t3-settings` 改作集成分支 `t3/frame`。
