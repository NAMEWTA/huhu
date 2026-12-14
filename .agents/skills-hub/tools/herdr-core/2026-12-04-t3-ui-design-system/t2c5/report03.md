# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report03.md
- 执行结果 — blocked，四例已修正，一例待 Lead 复跑取证

## 成果与运行指针

`t3/frame` 从 `8c380c8c` 推进至 `e94dd67b`，工作区干净。以下核对依据为 [T3 复跑日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-12345-t3.log)、[回归日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-12345-reg.log)、[回归 trace 与快照](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-12345-results/) 及 [规格](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md)。复跑目录保留了两例回归的 trace，T3 三例在该目录仅有日志指针。

| Lead 复跑用例 | 判定及修正 | 提交 |
| --- | --- | --- |
| T3 共享控件容器断点、焦点与粗指针命中 | 应用整合场景的失效点未确定。核对 `TabStrip`，按钮是 `IconButton` 的原生 click，弹层是 Radix `Popover` 加虚拟锚点。这条路径未走 DropdownMenu 的 `onPointerDown`。按钮的 `aria-haspopup="menu"` 排除按压缩放，粗指针使用 44×44 实体按钮，中心 `::before` 无指针事件，旧 `::after` 已排除。仅在虚拟显示中加载已构建版本的独立 `TabStrip`，使用实际 Electron 44.9.1／Chromium 152.0.7977.167 复刻前置鼠标动作和 CDP 角落点触。观察到 `pointerdown → touchstart → pointerup → touchend → click`，事件全到「标签排列」，菜单展开。在同版裸按钮也观察到同样的 click，改变触摸模拟配置未改变结果。现有整合日志只有最终 `aria-expanded=false`。因此保留 D2、D6、A02 的四角、真实触摸、非重叠和归焦断言，增加失败附件「标签排列触摸事件」，记录事件目标、指针类型、取消事件、展开属性变化和视口缩放。 | `e94dd67b` · `t3-ui-01-controls.spec.ts` |
| T3 外观三档密度重开、换 Vault 与失败回退 | 产品取消时序缺陷。引擎保存设置时先发布变更事件，渲染器收到事件会发起 `settings.get`。保存回执随后以 `revert: false` 取消并发读取，查询的迟到拒绝在已发布保存数据后把状态标为 `error`。设置页因此切成错误提示，原单选被卸载，刷新回来后焦点丢失。让取消恢复查询的可用状态再发布保存数据，回归测试将并发刷新挂起，修复前找不到原单选，修复后同一节点保持选中和焦点。移除上一轮手动方向键实现及其合成键测试，E2E 继续验证原生方向键、写失败回退保焦及重试。依据 A05 与票 02 的保存回执和方向键契约。 | `cb4d59c2` · `SettingsModule.tsx`、`AppearancePage.tsx`、`appearance-density.test.tsx` |
| T3 homecli 对齐、路径复制回执与真实终端保留 | 测试操作顺序和定位错误。1280px 的项目行已经由 `SpaceRow` 点击路径展开，下一次应出现「收起 … 项目」。先验证已展开，再执行真实收起和展开，在该项目内核对新会话。后续跨断点抽屉从页面定位，符合 `homecli-sidebar-drawer` 是模块内容兄弟节点的结构。保留布局、路径复制、真实终端及抽屉验收断言。依据 spec 的 homecli 项目分组与票 05 的窄窗导航要求。 | `a98d1330` · `t3-ui-05-workspaces.spec.ts` |
| hc01 A14 窄窗的机器行展开完整 SSH 目标与原因，键盘重试一次并刷新当行 | 测试入口变化。520px 按 D3 将 homecli 侧栏内容放进「会话导航」抽屉，机器管理由抽屉底部按钮打开。先打开抽屉再点击机器管理，保留原宽度、完整 SSH 目标、失败原因、键盘单次重试及行状态断言。 | `34707734` · `homecli-machines.spec.ts` |
| U01 窄容器数据表保留表头语义和可键盘滚动的命名区域 | 测试时序错误，与密度保存失焦机制不同。trace 中分类点击结束于 50852.711ms，`region.focus()` 开始于 50872.939ms。分类点击立即切设置页面，原生模态继续完成 200ms 退出动画，期间 DOM 可见但背景不能聚焦。等待抽屉卸载并验证归焦后再测表格，保留 500px、键盘滚动和行焦点断言。依据 D3、A05 与票 04 的归焦约定。 | `efcfdff0` · `layout-tab-menu.spec.ts` |

### 已运行的验证

逐次持共享验证锁，检查内存、cgroup 与磁盘后运行单文件。

| 文件 | 结果 |
| --- | --- |
| `packages/workbench/test/appearance-density.test.tsx` | 新回归修复前失败，原单选查到 `null`。修复后 6 项通过。 |
| `packages/workbench/test/app-shell-motion.test.tsx` | 20 项通过。 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 40 项通过。 |
| 临时 Electron 组件探针 | 1 项通过。先尝试 Ozone headless，窗口未启动。在隔离 Xvfb 显示中读取现有构建的组件和样式，原版 Chromium 152 的裸按钮和隔离 TabStrip 均收到触摸 click。无 Huhu 启动、无截图，探针已清理。 |

- 改动文件的 oxfmt、`oxlint -c oxlint.json` 和 `git diff --check 8c380c8c..HEAD` 通过。
- Modern Web Guidance 用于核对原生模态退出、单选键盘操作、44px 热区与展开控件状态。

## 未运行的验证

按约定未运行 Huhu E2E、构建、打包、全仓检查、类型检查或视觉检查。Lead 在新产物复跑上表五例，保留触摸用例的独立输出目录，以便读取新附件。UX15、UX17、F22 继续留给打包验收。

## 阻碍与接续

粗指针菜单的实际应用事件序列是定位所需的缺失证据。保留原失败动作未作产品猜测性修改。若 Lead 复跑仍败，从 Playwright 附件区分未送达 click、click 落在别处、命中后未展开、展开后又关闭四条路径。其余四项已提交修正。

## Lead 验收

- 2026-12-05 Lead 合入票 06 后构建复跑（`frame-all1-*`）：密度、U01 窄表、hc01 A14 通过；回归 24 例全部通过（3 例需打包目录跳过）。触摸附件已取得（落点被标题栏「搜索与命令」接收），homecli 用例前进到抽屉外点关闭。manifest 记 `done`，接 task04。
