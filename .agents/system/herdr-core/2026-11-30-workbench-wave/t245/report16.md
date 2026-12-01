# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task16.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task16.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report16.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U01-shared-layout.md
- 执行结果 — done

## 成果与运行指针

`wave/ux` 已通过 `git merge --no-edit main` 快进到最终候选基线 `cc6b4b6f42daf7136c9121d7255dc6bbe0b2bb77`。

- `8882c72d1ec6b885fda3750db3ceb611b0306f69` · 同步标签条、属性、YAML 标签、工具栏、配色、本地图形和邮件命令的 15 个旧用例。
- `03d8cbb550076f75f5329e42df534c4be1232404` · 千行滚动在启动前准备同样的任务记录，隔离原夹具的文件事件流。
- `76485bc0dc0000042da0a455c4b9b986e662c985` · U01 验收报告追加逐例判定和证据。

### 逐例判定与 Lead 复跑

| Playwright spec | 当前用例 | 判定与验收 |
| --- | --- | --- |
| `tests/e2e/perf.spec.ts` | 任务列表 1,000 行滚动：没有超过 50 ms 的长任务 | 旧夹具混入后台导入。启动前生成相同的 1,001 条记录，保留帧阈值、正向阻塞对照、DOM 行数、滚动距离和跨行 Tab 顺序。 |
| `tests/e2e/knowledge/comments-edge-rail.spec.ts` | D02：两条边缘按钮定位对应正文，可鼠标和键盘打开，窄窗详情开关时仍可点击 | 旧属性页签。用现行大纲页签离开批注，核对选中、正文对应标题以及同一批注能够重新打开，保留鼠标、键盘与窄窗命中。 |
| `tests/e2e/knowledge/editor-parity-shell-mounts.spec.ts` | YAML 标签筛选列出匹配笔记并能跳转 | 旧正文标签弹窗已按 K4 删除。断言正文井号仅为文本，标签列表按 YAML 精确筛选，键盘打开匹配笔记并核对正文。 |
| 同上 | 从源码返回富文本后，顶部属性图标仍能使用离线表情并保存 | 旧源码属性面板已按 K3 移除。确认源码显示 YAML，切回富文本选择离线表情，确认文件及源码回读值，也保留正文。 |
| `tests/e2e/knowledge/editor-s3-matrix.spec.ts` | 矩阵·Markdown 构造：按类型与内容逐项断言，无编辑打开关闭字节不变 | 旧正文标签节点。验证两个双链及普通井号正文，明确要求零旧标签节点，并保留构造和逐字节检查。 |
| 同上 | 矩阵·`/` 菜单逐项：35 个选项各从独立文档触发并验证命令效果 | K4 删除 1 项正文标签命令。明确断言旧命令无入口，逐项执行另外 35 个命令并验证效果。 |
| `tests/e2e/knowledge/editor-s3-toolbar.spec.ts` | F07：800px、1024px、1280px、1439px、1440px、1920px × 4 个缩放 × 4 个详情/批注状态（六例） | 六例均卡在旧属性页签。详情的非批注状态使用大纲。保持全部 96 格、单行、无遮挡、溢出和按钮操作。 |
| `tests/e2e/knowledge/layout-tab-menu.spec.ts` | U01 工作台 12 个标签单行溢出、多行稳定与重开保留 | 旧 DOM 祖先假设。边界比较使用真实滚动容器，另外验证 `aria-owns` 包含目标 tab ID。保留 12 项、两种排列、键盘、关闭和重开断言。 |
| `tests/e2e/knowledge/theme-ok-tokens.spec.ts` | F08：四主题的明暗色、紧凑与减少动效 | 旧属性页签。用真实 YAML 样本打开顶部属性，并继续审计批注、文件树菜单和减少动效。 |
| `tests/e2e/workflows/mail.spec.ts` | 工作台命令从首页打开邮件缓存搜索并交接焦点 | 命令和知识检索两个结果同含查询字样。用准确的命令角色与名称点击，保留邮件搜索框焦点和回焦断言。 |
| `tests/e2e/workflows/viewers.spec.ts` | F06：树、标签、引用、搜索与详情使用同一组本地图形 | 旧详情区没有原当前笔记图标。用真实反链验证「关联」仍渲染本地 Markdown 图形，继续检查其它入口和无外部请求。 |

### 已运行

- 对照全部 16 条原始 error-context 和 Playwright trace。[摘录](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c2-trace-review.log)
- 持共享锁以 Node 24.22.1 执行 `plugins/tasks/node_modules/.bin/tsx /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-fixture-probe.mts`，确认 Engine 读到 1,001 条唯一任务，YAML 精确筛选和 Markdown 反链数据符合拟复跑用例。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-fixture.log)
- 同条件执行 `plugins/tasks/node_modules/.bin/tsx /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-watcher-probe.mts`。首次查询均已返回 1,001 行。旧夹具启动后写入，随后 1.5 秒内仍有 1,001 个任务文件事件。启动前写入时同一窗口为 0。原 trace 的 133.3ms 帧间隔没有 CPU profile，具体耗时来源与修复后帧耗时留 Lead 严格复测。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-watcher.log)
- 10 份修改的 TypeScript 文件语法诊断为 0，定向 `pnpm exec oxlint -c oxlint.json` 与 `git diff --check` 通过。代码改动集中在测试及夹具，无产品包级类型检查。[语法检查](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-syntax.log) · [定向 lint](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-oxlint.log)

Linux Playwright 和严格性能测量由 Lead 复跑。Windows/macOS、真实 SSH 主机及密钥、真实远程 HC machine、release 打包未验证（用户自测）。

## 阻碍与接续

无。若严格性能用例仍失败，可单独启用 `HUHU_PERF_DIAGNOSTICS=1 HUHU_PERF_PROFILE=1` 保存文件事件、任务调用和 CPU profile。

## C3 复跑补充

Lead 已确认本任务 13 例通过。千行任务滚动最大帧间隔 17ms，超过原判定阈值的次数为 0。F07 的 800px 和 1024px 在前 12 格通过后，均在首个 200% 组合卡在已挂载的批注面板不可见。判定为产品布局缺陷。短详情栏的页头、页签及内边距耗尽内容高度，批注区按剩余高度排布为 0。[C3 日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c3-e2e-ux.log) · [trace 摘录](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-trace-review.log)

- `657ed0d12259acc69ffbd8e597671ff5ac28baaf` · 按详情栏可用高度启用整栏滚动。批注区随内容撑开，普通高度维持内部滚动。F07 增加批注输入框进入视口和指针试点击检查，保留原矩阵与全部工具栏断言。
- `74f3952165ee13ad24a6195eef22f9e911dbced4` · U01 业务验收追加诊断、验证和复跑入口。

### 已运行

- 持锁用 Node 24.22.1 运行 `node /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-inspector-probe.cjs`。真实样式的独立 Chromium 夹具中，两个短场景批注区高度由 0px 增至约 147px，整栏滚动后输入框可点击。较高的并排场景前后均为 277px，仍能在批注列表内部滚动。[探针日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-inspector-probe.log)
- `pnpm exec vitest run plugins/notes/test/comment-adapter.test.ts` · 2 项通过。`pnpm --filter @huhu/plugin-notes run typecheck` · 退出 0。
- 定向 oxlint、Notes 样式 stylelint 和 `git diff --check` 均通过。

### Lead 复跑

- `tests/e2e/knowledge/editor-s3-toolbar.spec.ts` · 「F07：800px × 4 个缩放 × 4 个详情/批注状态」及「F07：1024px × 4 个缩放 × 4 个详情/批注状态」。实际 Electron 布局待复验。

## Lead 验收

done。main 复跑：c3-e2e-ux 13 例通过（千行滚动最大帧间隔 17ms），657ed0d1 合入后 c4-e2e-f07 editor-s3-toolbar.spec.ts 15 例全部通过（/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c4-e2e-f07.log）。
