# #25 06 派发回执

- 终端 — t2d6
- 派发 — [task04.md](task04.md)
- 结果 — done，待 Lead 验收及提交
- 前置 — 03 `a9217546390fe2c1ac92d726e8693255368e2789`，04 `24125ae96c81a45d99eaf040e0cd3afa81136f6f`，05 `99e66069`
- 原型 — 重新运行仓库指纹脚本核对 11 个文件，目录 SHA-256 为 `9f6ebd0ae2d2ac3f0b9b5a49514ecd36747d2dd252b15b61a9939ae4fc37ce49`，与确认一致。[用户确认及原型定位](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/prototype-review.md)

## 页面与状态

| 原型对应 | 正式实现及选择器 |
| --- | --- |
| `sidebar`、宽窄切换和首屏 | 内置／外部、搜索及意图筛选使用共用工作台。小于 820px 使用 `SlideDrawer`，选中后焦点交给详情标题。入口 `plugin-list-open`、抽屉 `plugin-list-drawer`、行 `plugin-row[data-plugin=…]`、首次占位 `plugin-loading`。 |
| `selectedPanel` 与全关恢复 | `plugin-detail` 的「在此 Vault 启用」与 `desiredEnabled` 同步，表示选择。默认、来源、实际状态、原因和阻塞依赖读取 Engine。运行中、依赖阻塞、等待按需、失败待重试、回收待确认、只读和格式异常保留各自文案。选择器 `plugin-runtime-reason[data-reason]`、`plugin-retry`、`plugin-restore`、`plugin-readonly`、`plugin-preferences-unrecognized`。页头「固定卡片」回现有首页及 03 的固定卡片状态。 |
| `changeSelection`、`applySelection` | 使用服务端返回的两个精确数组，按清单版本重交；集合更新要求确认最新列表。取消关窗并归还焦点。确认 `plugin-confirm`，提交 `plugin-dependency-confirm`，查看 `plugin-also-enable` / `plugin-also-disable`；停用使依赖者暂停且保留各自意图。重置调用 `plugins.resetToDefault`。结果不明或操作失败重读列表、偏好修订与相关目录。 |
| `installDialog` | 从示例、桌面目录或 ZIP 进入同一权限预览；Web 使用共同示例目录。预览显示实际摘要、权限和清单默认，初始采用普通安装。每次向 `plugins.install` 传预览的 `expectedDigest`。勾选才提交 `enable: true`。摘要过期重新读取预览并复位勾选，需再次确认。安装成功进入所装扩展详情，分别显示运行、尚未运行及已安装但启动失败。入口 `plugin-example-install`、`plugin-install-folder` / `plugin-install-zip`，对话框 `plugin-permission-dialog`，摘要 `plugin-install-digest`，选择 `plugin-install-enable`，提交 `plugin-install-confirm`，更新提示 `plugin-install-preview-updated`。 |
| `trustDialog` | 使用当前行的权限和 `contentDigest`，取消保留原状态，确认传 `trustContent`。摘要过期从 Engine 重读最新摘要和权限，维持显式确认。入口 `plugin-trust`，摘要 `plugin-trust-digest`，提交 `plugin-trust-confirm`，更新提示 `plugin-trust-updated`。 |

生产文件位于 [插件中心](../../../../../../packages/workbench/src/plugins/PluginCenterModule.tsx) 与 [发现页](../../../../../../packages/workbench/src/plugins/DiscoverPanel.tsx)。复用设计系统的 `SlideDrawer`、`Dialog`、`DataTable`、密度 token 及 `data-control-toolbar`。实际安装的 Electron 为 44.9.1，Chromium 为 152.0.7977.167。Modern Web Guidance 用于原生模态、焦点归还、异步错误和窄屏列表。Web 使用同一原生对话框和基础布局。

协同变更仅进入 [能力投影](../../../../../../packages/kernel/src/capabilities/external-plugins.ts) 与 [Engine 回归](../../../../../../apps/engine/test/external-plugins.test.ts)。`plugins.inspect` 转发源包摘要，`plugins.install` 将可选 `expectedDigest` 交外部所有者校验。运行生命周期仍由 #24 接管。并发测试中两个 `Promise.withResolvers` 换为编译目标支持的 `new Promise<void>`，保留偏好提交的进入与释放时机。

## 定向验证

逐个经 `runs/unit-one` 执行。合计 46 项通过，`git diff --check` 通过。动效测试保留已有网关的 jsdom `<search>` 和 React `act()` 提示。

| 文件 | 结果 | 原始日志 |
| --- | --- | --- |
| `packages/workbench/test/plugin-center.test.tsx` | 6 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench_test_plugin-center.test.tsx.1796516053019169426.log) |
| `packages/workbench/test/system-motion.test.tsx` | 11 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench_test_system-motion.test.tsx.1796516057432021173.log) |
| `apps/engine/test/external-plugins.test.ts` | 29 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796516062989882211.log) |

## 给 07 的联验

- `tests/e2e/shell.spec.ts`「外部扩展（ACC-PL-03/04）：发现页安装快速剪藏，权限确认后运行命令写入收件箱；卸载保留数据」走显式启用时先勾选 `plugin-install-enable`。另保留普通安装的默认关场景，先断言未运行再从详情启用。
- 同文件「插件中心：停用知识库后 rail 项消失，依赖提示；重启后保持；再启用恢复」加入依赖确认、Esc 回焦、恢复默认与当前 Vault 选择复验。两端用同一组选项，窄屏从 `plugin-list-open` 打开目录。
- `tests/e2e/workflows/acceptance.spec.ts`「首页看板通过可信目录添加 Git 和 SSH 卡片，停用后保留 SSH 实例」可沿固定卡片与插件详情往返。按固定原型在桌面/Web 验证 1360×840、390×844，明暗和三档密度，并覆盖加载、只读、全关、重信任摘要换代及写入结果不明。
- 指定受影响的 Playwright、真实桌面/Web 截图、全量套件、构建及本轮类型复验未由实施者运行。未执行 Git 提交。
