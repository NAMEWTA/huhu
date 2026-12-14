# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t242
- task — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report12.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M11-workbench-release.md
- 执行结果 — blocked（一例 F10 的对象和根因待 Linux Electron 诊断）

## 成果与运行指针

`git merge --no-edit main` 快进到 `cc6b4b6f`。逐例检查 Lead 日志、error-context 和 trace，共七例。

- `25428a8b` 修订六例验收定位与等待。
- `f179fbb4` 补 H06/F10 的 CDP 保留节点诊断。
- `4120858b` 记录 M11 实施与待查点。

| Spec 与用例 | 判定与处理 |
| --- | --- |
| `tests/e2e/knowledge/journey.spec.ts`「A02/A03/OP-D11：隐藏后原标签、双链和搜索仍可访问，重启后从管理恢复」 | 初判为 spec 时序。原轨迹中 Wiki chip 已有 DOM，但按 Enter 后仍在入口笔记。先等待 chip 的解析状态到 `resolved` 再按 Enter，并让搜索点击命中的准确路径。仍断言树隐藏、原文写入、双链与搜索回到同一文件、重启后管理恢复。候选复跑核实该判定。 |
| `tests/e2e/knowledge/session-flush.spec.ts`「C06 结算待定时退出并重启（恢复草稿）」 | spec 过期。重开助手会点击最先出现、含查询字样的「在知识库检索」入口，文件面板随即隐藏。改为匹配 `退出交付.md` 命中，等待对应文档标签选中，再点击恢复。保留重启提示、草稿和磁盘原件断言。 |
| `tests/e2e/knowledge/session-flush.spec.ts`「C06 切 Vault 前从尚未报告 dirty 的编辑器收集修改」 | 同一 spec 定位问题。复用精确重开助手，保留切回原 Vault、仍可读耐久草稿及恢复编辑内容的断言。 |
| `tests/e2e/workflows/acceptance.spec.ts`「W05-W06 最近笔记定位文件，失效与撤权在单卡内恢复」 | spec 过期。轨迹中目标笔记正文和选中的标签均已呈现。按 U01 查找共享 TabStrip 的精确文档 `tab` 并断言选中，继续核查错误、撤权、恢复及另一篇未被打开。 |
| `tests/e2e/workflows/acceptance.spec.ts`「命令面板：桌面和 Web 按命中身份打开任务、收件项与带井号的笔记」 | spec 过期。失败上下文显示进入知识检索，原因是旧断言按整行包含查询文字点击。改按 `option` 可访问名称的标题边界定位，保留部分词查询和两个入口对任务、收件项、带井号笔记的身份断言。 |
| `tests/e2e/workflows/acceptance.spec.ts`「知识库：详情“关联”显示关联任务；笔记菜单“保存版本”写入版本历史」 | spec 过期。全局模糊标签同时命中文档标签「关联笔记」与 Inspector 标签「关联」。在详情面板内精确定位，保留关联任务内容与版本历史写入断言。 |
| `tests/e2e/knowledge/leak.spec.ts`「H06 / F10：逐轮打开、切换并关闭笔记和预览（200 轮）」 | 资源回归，根因待定位。第 100 到 200 轮增加 2,000 个监听器和 18,800 个 DOM 节点。活跃 Y.Doc、Tiptap、CodeMirror、编辑器 MutationObserver 和 Worker 均归零。原附档只有总数。失败时追加 CDP 文档计数与脱离 DOM 根摘要，保留 200 轮默认值和全部预算断言。 |

Linux 用 Node 24.22.1 和共享验证锁 `/home/wta/projects/huhu/temp/dev/verify.lock`，逐文件执行以下检查。

| 命令 | 结果 |
| --- | --- |
| `pnpm --filter @huhu/editor exec vitest run -c vitest.vendor.config.ts --project ok-app src/vendor/open-knowledge/app/src/editor/extensions/wiki-link.doc-activation.test.ts` | 12 通过 |
| `pnpm exec vitest run packages/workbench/test/palette.test.ts` | 4 通过 |
| `pnpm exec vitest run plugins/notes/test/document-session.test.ts` | 119 通过 |
| `pnpm exec vitest run plugins/notes/test/explorer-deps.test.ts` | 11 通过 |
| `pnpm exec vitest run plugins/notes/test/orca-pdf-load-recovery.test.ts` | 3 通过 |
| 以上四份 Playwright spec 的 `pnpm exec oxlint -c oxlint.json <文件…>` 和 `pnpm exec oxfmt --check <文件…>` | 均退出 0 |

改动限四份根目录 Playwright spec，无包级 typecheck 适用。原始日志与 trace 摘录见 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M11-workbench-release/` 下的 `task12-t242-*`。

## 阻碍与接续

F10 的原附件 `leak-f10.json` 仅有计数。等待 Lead 在包含 `f179fbb4` 的候选上通过共享验证锁运行 `LEAK_ROUNDS=20 pnpm e2e tests/e2e/knowledge/leak.spec.ts -g 'H06 / F10'` 并交回 `leak-dom-counters.json`。按该证据修复产品后，以默认 200 轮复跑。上表其余六例由 Lead 定向复跑。Worker 未运行 E2E、构建、打包或全量套件。

未验证（用户自测） — Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine、release 打包。

## Lead 验收


## 补充执行记录

Lead 候选 `main@70102ff1` 的 C06 两例和工作流三例均已通过。

- A02 — 产品缺陷。Explorer 与编辑器共用 OK 页面缓存。Explorer 的 `/api/pages` 走空清单兜底，刷新时可把已存在笔记覆盖为 unresolved。提交 `e18b4ca6` 从现有获准 Markdown 清单提供页面路由，同次刷新共用一次清单读取，文件树隐藏与双链解析各走自己的入口。新增回归在旧版本返回空页面集合，修复后通过。待 Lead 复跑原 A02/A03/OP-D11。
- H06/F10 — 20 轮仍超预算，新增 160 个监听器、预算 50。诊断实际写入旧 `trace.zip`，内部文件为 `attachments/8760283b0e23db154f02886c6cc852b3a20c3094`。已提取至 M11 附件 `task12-followup-leak20-dom-counters.json`。20 棵脱离 DOM 的笔记文档子树和 41 棵标签项子树仍被保留，原摘要缺少保留路径。诊断提交 `9a0db337` 额外写出独立 JSON 和按需堆快照，保留现有验收阈值。产品修复待快照定位。
- M11 实施记录提交 `c9392c33`。

持共享锁、Node 24.22.1 检查。以下四项逐文件 Vitest，另运行 `pnpm --filter @huhu/editor run typecheck` 及三份改动文件的定向 oxlint、oxfmt，均退出 0。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/editor/test/host-files.test.ts` | 20 通过 |
| `pnpm exec vitest run packages/editor/test/host-fetch-scope.test.tsx` | 6 通过 |
| `pnpm --filter @huhu/editor exec vitest run -c vitest.vendor.config.ts --project ok-app src/vendor/open-knowledge/app/src/editor/extensions/wiki-link.doc-activation.test.ts` | 12 通过 |
| `pnpm exec vitest run plugins/notes/test/explorer-deps.test.ts` | 11 通过 |

Lead 在包含诊断提交的候选持锁运行下列命令。若仍超预算，回传输出目录的 `leak-heap.heapsnapshot` 本机路径即可。

```sh
LEAK_ROUNDS=20 LEAK_HEAP_SNAPSHOT=1 pnpm e2e tests/e2e/knowledge/leak.spec.ts -g 'H06 / F10'
```

修复后按默认 200 轮验收。附件与校验日志位于 M11 附件目录的 `task12-followup-*`。

## F10 堆快照定位与修复

- Lead 候选产物用 `ee2be0d7` 构建。20 轮增加 160 个 JS 监听器，预算 50。堆快照的保留链指向 React Aria 3.53.1 的 `transitionsByElement` Map，经模式指示器／关闭按钮持有 20 棵已卸载笔记子树和 41 棵标签项子树。按 Node 与保留边抽取的原始结果见 M11 附件 `task12-heap-retainers.log`。
- `38c6612c` 对现有依赖打补丁。取消监听保留到最后一个 CSS 属性结束，DOM 移除时主动清理脱离节点和监听器，过渡集合清空时断开观察器并结算等待回调。发行包三种模块格式同步。锁文件只更新 3.53.1 的补丁哈希及其引用。复用台账同提交记录。
- 两条回归分别复现移除整个过渡子树却没触发清理、两个 CSS 属性取消时第二次事件丢失。原依赖均失败，修复后整个文件 11 例通过。
- `4a072f52` 更新 M11 实施记录。

持 `/home/wta/projects/huhu/temp/dev/verify.lock` 使用 Node 24.22.1。

| 核对 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/ui/test/date-fields.test.tsx -t 'F10'`（修复前） | 2 例均因取消监听器未清理而失败 |
| `pnpm exec vitest run packages/ui/test/date-fields.test.tsx`（修复后） | 11 例通过 |
| `pnpm --filter @huhu/ui run typecheck` | 退出 0 |
| 改动测试文件的 `pnpm exec oxlint -c oxlint.json` 和 `pnpm exec oxfmt --check` | 均退出 0 |
| `pnpm install --frozen-lockfile --offline` | 退出 0 |

Lead 安装补丁依赖、重建候选后，持锁运行 `pnpm e2e tests/e2e/knowledge/leak.spec.ts -g 'H06 / F10'`，保持默认 200 轮和现有阈值。A02 的候选复跑按原安排。原始日志位于 M11 附件 `task12-heap-*`。

## Lead 最终验收（补记）

**done**（2026-12-01，Lead）。`e18b4ca6`、`38c6612c`、`4a072f52` 均已合入 `main`。`c7-e2e-journey.log`（A02/A03/OP-D11 2/2 passed）与 `c8-e2e-leak200.log`（H06/F10 默认 200 轮 2/2 passed，3.7m）均已通过，详见 [M11 验收报告](../../../../dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/evidences/M11-workbench-release.md)。回收临时 worker `t242` 及 `wave-knowledge` 检出。
