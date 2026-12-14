# UI03 任务与收件箱公共控件回执

执行者 `t2dw`，任务 [task08.md](task08.md)，指定检出 `seven-ux-perf`。基线为 `b1d1a328`，交付分支 `batch/seven-task-inbox-controls`，最终头 `a5bf47d96998f12d03ef3b75caa2252a1a10b787`。

| 提交 | 内容 |
| --- | --- |
| `67d04491`、`a1176bdf`、`24b97577` | 核心内容按钮、完成圆圈、圆形提交、可调键盘分隔条和动效。按已授权出口交付。 |
| `f01eda52` | Tasks 与 Inbox 生产消费转用共享控件，删除两域的原生按钮绕行、私有动效和重复样式。 |
| `03ca3ca2` | 收紧三个按钮的公开类型和运行时样式入口，迁到具名角色，补正反类型及作者夹具。Lead 已整合。 |
| `50d63bc0` | 给 Mail 与 Notes 的输入聚焦型列表提供具名 `option`，将共享 SHA 交 A 和 Lead。 |
| `1d56e6fd`、`a5bf47d9` | 改用装饰色点、真实展开按钮和公共语义色验证 Tasks 行和分组。 |
| `6ca0ab5f`、`4762bb10` | 收件转换限定原记录身份，确认真实指针命中，补 renderer trace。整理提醒等确认框退场和返焦再发下一次 Escape。 |
| `afd9991c` | 首页身份徽标的窄屏隐藏回到业务容器，转换结果使用紧凑公共按钮，标签编辑采用标准输入、Field 标签和业务排列。 |

- Tasks 将原生完成、任务标题、路径、折叠、日历、属性、快捷提交和拖动分隔条接到核心组件。分类色落在按钮内的装饰点。Tasks 自己保留栏宽上下限、保存、树缩进、依赖轨位置及列表排列。真实详情、完成／重开、键盘和批选沿原业务回调。
- Inbox 将记录预览、来源清除、关联图片和首页入口接到具名内容按钮，使用核心折叠、类别计数、选中反馈和结果动效。批量归档、撤销、转换、搜索、窄屏返回和附件保持现有入口。粗指针尺寸由核心 CSS 统一提供。
- `ContentButton`、`CompletionButton` 和 `RoundSubmitButton` 拒绝调用方 `className` 与 `style`。圆形提交以具名数值 `diameter={32}` 表达既有可见尺寸。具名 `option` 要求 `id` 与 `aria-selected`，输出同一个原生按钮，固定 `role="option"`、`tabIndex=-1`，在鼠标按下时取消默认焦点转移，保留真实点击。
- 修改参照已有核心控件、SwipeCategoryBar、MotionProvider、DataTable 与 MailPaneSeparator，也使用 Modern Web Guidance 的工具栏、表单和可访问性资料。任务长列表的分组、千行挂载路径和 TasksModule/TaskPages 的写域保留给原归属。

## 已运行

| 文件 | 实际结果 |
| --- | --- |
| `plugins/tasks/test/column-separator.test.tsx` | 4/4，发布当前宽度和关联栏，箭头、Home／End、双击及拖动限幅。 |
| `plugins/tasks/test/task-quick-add.test.tsx` | 12/12 |
| `plugins/tasks/test/task-rows.test.tsx` | 13/13 |
| `plugins/tasks/test/task-folder-views.test.tsx` | 10/10 |
| `plugins/tasks/test/tasks-module.test.tsx` | 72/72 |
| `plugins/inbox/test/inbox-actions.test.tsx` | 21/21 |
| `plugins/inbox/test/inbox-image-origin.test.tsx` | 5/5 |
| `plugins/inbox/test/inbox-navigation.test.tsx` | 14/14 |
| `packages/ui/test/control-feedback.test.tsx` | 11/11，含列表选项防止鼠标按下移焦和保留原生点击。 |

- 公共按钮类型反例以 `/tmp/huhu-seven-run 12 pnpm exec tsc --noEmit --jsx react-jsx --skipLibCheck --target ES2023 --moduleResolution bundler --module esnext --strict --exactOptionalPropertyTypes packages/ui/test/author-button.type-tests.tsx` 验证通过。范围含任意样式、非法角色值、错误直径和列表选项缺少 ID 或选择状态。
- `/tmp/huhu-seven-run 12 node --test --test-name-pattern 'UI03 内容控件' scripts/ui-author-fixtures.test.mjs` 1/1，合法具名角色和容器布局通过，内联改色及三个公共控件上的私有外观覆盖均命中对应诊断。


定向验证均经 `/tmp/huhu-seven-run 12` 全机锁逐文件运行。各提交的 `git diff --check b1d1a328..HEAD` 通过。

## 真实验收与缺口

- UX09 旧验收出现两个不同问题。W-A 持久计划默认暂停，扫描的立即运行受启用状态门控。UX09 专用用例正确命中「查看触发记录」，确认框退出阶段和其后的右下通知拦截了点击。原分支独立提交 `2e8e1d42fbbbfbde1279da452b3fb20fdc04809f` 在 W-A 显式启用并读回计划状态，把详情历史按钮放到标题旁并等待原生确认框离场。[旧失败日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux09-fields.log)
- Lead 的后续实跑中，UX09 专用 Electron 1/1，W-A 1/1。W-A 覆盖第二意图不重复派遣，以及原任务与中心读取同一笔受控结果。[UX09 实跑](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux09-pointer.log) · [W-A 实跑](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/wa-settled.log)
- UI03 初轮 Linux Electron 的千条收件到第二个来源「需要记录」时，旧 Playwright `test.trace` 记载行 click 返回后「转为笔记」一直未出现。旧包只带测试调用记录，没有 renderer DOM 快照、鼠标目标或选中记录，无法还原首次失败时的落点。新夹具从持久层取得唯一来源 ID，要求标题定位和 ID 一致，核对 `aria-current` 及活动详情，只在该记录内提交并打开原结果。原正文、结果 ID、归档撤销、任务／笔记／档案读回及二次撤销均保留。失败时保存 renderer trace 和合成夹具的实际指针目标。[两处初轮失败](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui03-mail-native.log)
- 提醒 trace 中「继续编辑」点击后 4ms 内第二次 Escape 发出。「放弃更改」仍解析到正在退场的确认框，动作性检查多次报告不稳定，最终按钮卸载。现在先等待确认框关闭、焦点回原生父框，第二次 Escape 后核对新确认获得焦点，再真实点击放弃。
- Lead 用同一整合制品和 `6ca0ab5f` 复跑，Linux Electron 千条收件完整旅程与提醒返焦 2/2，分别为 1.1 分钟和 4 秒。前一轮同时观察到 Tasks 三种密度的千行滚动、原生键盘与批选 1/1，分类、归属、日期与依赖查找 1/1。实际作者审计的当前输出没有 Tasks 或 Inbox 源路径诊断。[收件复跑](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui03-inbox-receipt.log) · [Tasks 实跑](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui03-mail-native.log) · [整合作者审计](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-scope-latest.log)
- 最终版把附加记录升级为 `pointerdown` 与 `click` 都指向同一真实记录和 `capture-item` 的断言。该新增断言、布局寄主迁移后的整合 Electron，以及公开 Web 320／390 CSS px 实际命中与返焦，交 Lead 在最终候选串行复跑。本 worker 未运行产品构建、全仓检查或系统读屏。
