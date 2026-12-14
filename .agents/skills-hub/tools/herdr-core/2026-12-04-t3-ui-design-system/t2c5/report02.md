# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report02.md
- 执行结果 — done

## 成果与运行指针

`t3/frame` 从 `a8c138a1` 修正至 `a9343107`，五个提交均带 `Refs: Issue #22 集成修正`，工作区干净。Lead 的 [T3 日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-1234-t3.log) 和 [回归日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-1234-reg.log) 是本轮复查的运行证据。[回放目录](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-1234-results/) 可读到窄表回归的 trace 和快照。T3 四例在该目录没有独立 trace，根因复核使用失败日志、源码、[规格](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md) 和定向测试。

| Lead 复跑用例 | 判定与修正 | 提交 |
| --- | --- | --- |
| T3 共享控件容器断点、焦点与粗指针命中 | 产品触摸热区问题。日志中四角命中查询及邻项间距通过，CDP 点角落后菜单仍闭合。旧实现在 28px 按钮盒外用伪元素扩展热区。Chromium 的触摸手势还会按候选元素几何调整目标，`elementFromPoint` 的命中不足以证明触摸激活。将标签工具的菜单按钮实际盒扩大为至少 44×44，使用独立的圆角伪元素绘制中心 28px 底色。移除该组重复的伪元素命中层。依据 D2、D6、A02，与票 01 对可见盒和实际热区分别量测的要求。E2E 仍点同一角落、检查邻项及 Escape 归焦。单体 Chromium 158 的旧样式也能接到无干扰触摸，原桌面手势在何处丢失仍待实包复跑定位。[Chromium 触摸目标调整实现](https://chromium.googlesource.com/chromium/src/%2B/79cbcdf6fbd6bd8d204e7229e21ae4235a70dc9d/third_party/blink/renderer/core/page/touch_adjustment.cc) | `9efc4b73` · `btn.css`、`tabs.css`、`t3-ui-01-controls.spec.ts` |
| T3 标签关闭槽、390px 滚入与取消归焦 | 产品提交时序缺陷。对话框关闭后的单帧回调若早于父组件移除触发按钮，就会退出且以后不再归焦。增加确定性的测试，让父组件提交晚于这一帧，修复前焦点停在 `body`。改由 `TabStrip` 布局 effect 在触发点实际移除后聚焦相邻标签，也会尊重已经移到其他控件的焦点。依据 A05、会话标签规格及票 01 的取消回原点和确认后下一可用标签要求。原 E2E 断言保留。 | `ceada0a8` · `TabStrip.tsx`、`shared-layout.test.tsx` |
| T3 外观三档密度重开、换 Vault 与失败回退 | 产品方向键路径缺口。Lead 的第一次 ArrowRight 已选中并持久保存紧凑档，第二次未观察到触摸档焦点。孤立原生单选在 Chromium 158 连按方向键后可保留目标焦点，原 Electron 场景没有 key/focus 事件顺序可确认具体丢焦环节。保留原生单选及 Tab/空格语义，在密度组内明确处理四个方向键，同一步聚焦并通过现有单选写路径选中目标。E2E 在错误响应前后分别验证焦点并确认请求命中，保留已保存选项、根属性、磁盘和重试断言。依据票 02 的方向键单选、失败回退保焦及 spec A05。 | `fe9dfa91` · `AppearancePage.tsx`、`appearance-density.test.tsx`、`t3-ui-02-appearance.spec.ts` |
| T3 双表 390px 五种状态与固定操作列 | 测试定位范围错误。自动化模块保持计划目录挂载，目录空态和运行记录加载分别拥有 `.hu-data-table-message`。限定到包含具名“运行记录”表的边框，加载、失败、原始空、筛选空和正常状态仍使用同一路径。依据 spec §行为规格与票 03 的双表五状态约定。 | `b59a0bb5` · `t3-ui-03-tables.spec.ts` |
| U01 窄容器数据表保留表头语义和可键盘滚动的命名区域 | 测试入口随既定产品行为变化。500px 下工作台功能栏按 D3 及 spec 左侧抽屉规格隐藏。改走工作台导航抽屉的设置项，再走设置分类抽屉打开快捷键页。保留 500px、具名滚动区域、列头、横滚和行焦点断言。 | `a9343107` · `layout-tab-menu.spec.ts` |

### 已运行的验证

每次在共享锁下复查内存、cgroup、磁盘与 inode，再执行单文件 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。

| 文件 | 结果 |
| --- | --- |
| `packages/ui/test/shared-layout.test.tsx` | 关注用例修复前失败，父组件移除触发点后焦点为 `body`。修复后 8 项全部通过。 |
| `packages/workbench/test/appearance-density.test.tsx` | 模拟键盘在 jsdom 只能覆盖应用侧事件处理，修复前焦点仍在默认项，修复后 6 项全部通过，含连续两次方向键和失败后保焦。 |
| `packages/workbench/test/app-shell-motion.test.tsx` | 20 项通过。 |

- 同一共享锁下执行仅包含按钮和单选标记的定向 Vitest 探针。无头 Chromium 158 中，新按钮盒实测 44×44，中心底色 28px，角落 CDP touch 收到按钮 click。探针还核对了原生单选在微任务回退选中值时的焦点。未启动 Huhu，此探针已清理。
- 改动文件格式检查、改动 TS 文件 `oxlint -c oxlint.json`、`git diff --check a8c138a1..HEAD` 通过。
- Modern Web Guidance 用于核对粗指针热区、关闭对话框后的归焦以及原生表单键盘入口。

## 未运行的验证

- 按派发约定未运行应用 E2E、构建、打包、全仓检查、类型检查或视觉检查。Lead 在重建后复跑上表五例。触摸用例保留真实角落点击，密度用例保留同一段连续键盘操作并区分失败响应前后。
- UX15、UX17、F22 留到指定已构建 Linux 桌面目录的验收阶段。

## 阻碍与接续

无实施阻碍。触摸和密度键盘的 Electron 整体行为待 Lead 在新产物中确认。

## Lead 验收

- 2026-12-05 Lead 合入票 05 后构建复跑（`frame-12345-*`）：标签归焦、双表五状态通过；触摸菜单与密度方向键仍失败，U01 窄表前进到区域焦点断言失败。manifest 记 `done`，接 task03。
