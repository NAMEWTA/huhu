# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report01.md
- 执行结果 — done

## 成果与运行指针

`t3/frame` 从 `3f8c29aa` 修正至 `a24ba8d4`，工作区干净。以下用例和修正依据对应 [Lead 失败日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-124-e2e.log)、[回放原件](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/frame-124-results/) 和 [确认规格](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md)。回放 ZIP 的 `test.trace` 记录了动作和断言，附件提供失败时的无障碍快照。

| Lead 复跑用例 | 根因与修正 | 提交 |
| --- | --- | --- |
| T3 共享控件容器断点、焦点与粗指针命中 | 测试定位错误。快照中“SSH 主机目录”内已有输入，`HostDirectory` 通过 `SearchBox` 把测试 ID 交给 `.hu-search-box` 内的 input。原 `filter({ has })` 在候选搜索框内再次查找上层目录，结果为空。采用相对候选搜索框求值的测试 ID 定位。保留 D2、D6、A02 的容器 819／820px、触摸与焦点断言。 | `61c86812` · `t3-ui-01-controls.spec.ts` |
| T3 标签关闭槽、390px 滚入与取消归焦 | 测试操作序列错误。基线 `23e6baf1` 的 `NotesModule.focusTab` 切换活动路径，带路径键的 `NoteDocument` 卸载并归还租约。基线 `DocumentSessionRegistry.settle` 用 `flushForExit` 保留手动草稿，随后 `reopenDraft` 读取磁盘并提供恢复入口。01 的 `TabStrip.activate` 仍直接调用同一 `onActivate`。日志在切回时读到原正文，符合基线路径。夹具在应用启动前建档，输入后确认编辑器与未保存状态，切回从 `note-draft-restore` 恢复，确认草稿文本及原文件内容。标签项的 `has` 同时改为相对定位，保留 390px、关闭槽、取消与确认归焦断言。依据 spec 的 A07 及 01 验收中“快速切换保留草稿”。 | `e1c86c3b` · `t3-ui-01-controls.spec.ts` |
| T3 外观三档密度重开、换 Vault 与失败回退 | 测试注入缺口。旧夹具用 `page.route` 发送一次错误 envelope，日志只观察到“已保存设置”，回放缺少网络记录，无法确认原路由命中。源码确认 `SettingsModule.update` 经 `EngineClient.call` 向当前 Vault 的 `/api/v1/call` 发 POST，默认实现动态读取渲染进程 `fetch`。测试在该调用点拦截一次 `settings.update` 的 `touch` 补丁，并断言请求确实进入注入点。继续断言错误提示、焦点保留、原选项、根属性、磁盘值及真实重试。依据 spec §行为规格的保存失败约定与票 02 验收。原 Playwright 路由漏接的具体原因缺少运行证据。 | `b9aec39f` · `t3-ui-02-appearance.spec.ts` |
| T3 四主题设置组 12px 与 32rem 断点 | 产品 CSS 集成缺陷。原桌面产物 `src-BW1YKZ73.css` 和 Web 产物 `src-DQBGmhHh.css` 都在各自 `index-*.css` 之前链接，第一条是 `@layer shell`。层首次出现就确定优先级，随后 `components` 的单选 15px 尺寸盖过外观的铺满规则。两端 HTML 在 Vite 附加样式链接之前声明与 UI 样式入口一致的完整层序，触摸档 44px 保持原断言。依据 D6、spec 三档密度与确认原型 `scenes.css` 的 `.density-option`。 | `a24ba8d4` · `apps/desktop/src/{renderer,web}/index.html` |
| T3 工作台及设置左抽屉 819／820、归焦与减少动态 | 同一 CSS 集成缺陷。原构建载入顺序使 `components` 的基础 `width: min(320px, calc(100vw - 28px))` 盖过 `shell` 的导航宽度，320px 下正好得到日志中的 292px。先声明完整层序后，由导航变体使用 `min(380px, 90vw)`，对应确认原型 `scenes.css` 的 `#navigation-drawer`。保留宽度、背景不可交互、断点、归焦和减少动态断言。依据 D3、A05、A06。 | `a24ba8d4` · `apps/desktop/src/{renderer,web}/index.html` |

### 已运行的验证

启动前逐项核对可用内存、cgroup、磁盘和 inode。各次测试均使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>` 串行执行。

| 文件 | 结果 |
| --- | --- |
| `packages/ui/test/shared-layout.test.tsx` | 5 通过 |
| `plugins/notes/test/document-session.test.ts` | 119 通过 |
| `packages/workbench/test/appearance-density.test.tsx` | 5 通过 |
| `packages/workbench/test/app-shell-motion.test.tsx` | 20 通过 |

- 改动文件的 `oxfmt --check`、两份 TS spec 的 `oxlint -c oxlint.json`、`git diff --check 3f8c29aa..HEAD` 均通过。
- 只读核对两端原构建 HTML 和 CSS 的链接及层顺序。用仓库 Lightning CSS 对新入口声明做单段压缩检查，两份结果均完整保留标准层序。核对 Vite 8 的 HTML 转换，内联样式写回原位置，构建 CSS 链接追加至 head 尾部。Modern Web Guidance 的 cascade layers 指南用于确认顺序应在第一份样式前声明。桌面捆绑 Chromium 为 152.0.7977.167。

## 未运行的验证

- 按派发约定，实施者未运行 E2E、构建、打包、全仓检查和视觉检查。桌面与 Web 的实际计算尺寸、键盘注入命中和焦点结果待 Lead 构建后复跑。
- Lead 在新产物串行复跑 `t3-ui-01-controls.spec.ts`、`t3-ui-02-appearance.spec.ts`、`t3-ui-04-shell.spec.ts`。前表五例的修正依据均已核对。建议同次保留 04 中原已通过的「T3 命令面板图槽、输入法与焦点恢复」，覆盖层序修正后的共用样式。

## 阻碍与接续

无实施阻碍。验收以 Lead 对新产物的 E2E 复跑为准。

## Lead 验收

- 2026-12-05 Lead 合入票 03 后构建复跑：「四主题设置组」「左抽屉」通过，层序修正有效；其余 3 例前进到新的断言点失败，另有 03 一例与回归一例。manifest 记 `done`，接 task02 继续。日志 `temp/dev/2026-12-04-t3-ui-design-system/frame-1234-*.log`。
