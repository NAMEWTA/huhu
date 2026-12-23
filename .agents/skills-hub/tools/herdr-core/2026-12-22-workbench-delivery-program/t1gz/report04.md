# t1gz · 整合修正独立 Diff 复核

**APPROVE。** 上轮 B1 已关闭。H03 改为检查真实批注空态的双向翻译，T2 改为在既有任务仍有未提交正文时使 Web 会话失效。两项均符合各自场景，未发现通过删除业务判据、跳过测试或更改产品行为掩盖故障。本结论仅适用于指定两笔提交。

## 范围与方法

2026-12-23，Windows PowerShell。环境 `HC_TERMINAL_ID=t1gz`，与 `../manifest.tsv:9` 的 `t1gz / task04.md / active` 一致。已核对 `../topic.md:7–18`、根 `AGENTS.md` 和 `dev-review`，按前端指南区分源文案、DOM 内容、可见状态、焦点和提交时机。

整合检出为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`，分支 `feat/workbench-delivery-integration`。主检出与整合树均有既存改动。整合树初查有 A01 两份修改、program.md 修改和两份未跟踪证据。交回前复查又出现 A06、A07、A11 三份证据和 `plugins/safe/test/personal-workspace.test.tsx` 的未提交改动。所有工作区内容均排除，涉及 A06/A07 的证据引用只取目标提交版本。按 Git 对象读取下列直接父子链，`git merge-base` 与指定起点相同，`git diff --check` 退出 0。

| 节点 | 完整提交 | 受审内容 |
|---|---|---|
| 基点 | `a4a190e3ea43e696263e3464df6e663187f1db19` | 原始测试与修复前目录 |
| E2E | `e4ea3132aa73352fb69927a09810bbfa67a1b648` | 仅两个 spec，+12 / −5 |
| 目标 | `cfcd785d1ff0cc11de43303d10cbc048cdc21822` | 仅格式配置与 8 个 ORCA 文件，+18 / −84 |

除注明基点外，代码行号均指目标提交。规格路径相对 `.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/`。日志来自主检出 `temp/skills-hub/dev/`，下文 P 指其下 `2026-12-22-workbench-delivery-program/`，A 指 `2026-12-22-product-perfection-overhaul/`。

## 一、规范轴 · ORCA 来源与格式边界

**B1 关闭，可以接受。** 对照 [上轮报告](report03.md) 逐项复核如下。

- **文件集合与字节。** `plugins/notes/src/vendor/orca/pdf/` 在原基点 `48f5a830c75279547f6d5261c0cb5d25e14bb65d` 和目标上的 Git tree 均为 `0b2c25a66a4be83ae316a57e76b456c00cae179c`，限定目录的 `git diff --exit-code` 无输出且退出 0。另以原始 Buffer 比较目录全部 13 个文件（10 个 TS、两份说明和 LICENSE），13/13 与原基点逐字节相同，13/13 与来源清单中各自的 SHA-256 相符。修复前与目标差集正好是上轮列出的 8 个 TS。
- **清单与校验强度。** `docs/upstream/ok-parity/orca-replay.json` 和 `orca-replay.patch.gz` 在原基点、本轮起点和两笔受审提交的 blob 均分别为 `dbbcc3644b786b8cbd9e3830b66c1e213ccecdab`、`0f3ad0d2d6eebc8e55e87fad8796468c5ac1977c`。没有重签、替换补丁或修改 `scripts/ok-patches.mjs:169–174,221–229,308–311` 和 `.github/workflows/ci.yml:163–175` 的逐文件校验。
- **排除边界。** `.oxfmtrc.json:3,18–21` 保留 120 列，只新增 `plugins/notes/src/vendor/orca/pdf/**`，与校验脚本的 ORCA 根目录完全一致。未扩展至整个 Notes、其他 vendor 邻接目录、宿主 PdfView 或测试。相较上轮记录的 2,270 个格式检查文件，修复后 2,260 个，减少 10 与受保护目录内全部 TS 数量相符。实际需要恢复的只有其中 8 个，另两个原来就未被改写。
- **已有运行证据。** `P/vendor-pre.log:1–15` 明确记录清单不符及全部 8 个文件，`P/vendor-post.log:1` 记录 OK 与 ORCA 目录和字节均有来源登记，`P/vendor-format-02.log:1–5` 记录 `oxfmt --check .` 通过。三份日志中的 DEP0190 提示来自进程调用，未把它算成业务失败。
- **证据限度。** `A/replay-format-01/out.log:1` 写明重放范围是 `48f5a830c..66549c7b0`，1,891 项、120 列、`different=[]`。它解释了原格式批次可被复现却仍会改写供应商文件。该日志没有覆盖本轮目标或固定上游补丁重放。本轮未执行格式器、供应商检查、上游重放或 CI。

## 二、规格轴 · 两项 E2E 修正

### A06 / H03　即时切换知识库编辑器语言并保留未保存草稿

**通过。** `spec.md:14`、`tasks/06-notes-inline-find-plaintext-and-editor-fixes.md:5–8,13–14` 与同名实施证据第 24 行要求保持共享编辑会话、批注与语言相关的编辑器行为。该 H03 用例的既有目标是即时切换和保留草稿。样本没有批注，也未执行选区新增操作。

1. **原失败。** `A/w1-alignment-01/out.log:19–42` 明确定位基点 `tests/e2e/knowledge/i18n-zh-hans.spec.ts:362`。5 秒内 14 次找到面板，预期 `Add comment`，实际为 `Comments0No comments yet. Select text in the document to add one.`。面板已加载英文空态。
2. **真实文案。** `plugins/notes/src/ui/useKnowledgeLocale.ts:4–5` 读取设置，`comments/CommentsPanelSurface.tsx:19,43–56` 传入语言，`packages/editor/src/rich/comments.tsx:92–103` 通过 OkRoot 渲染实际面板。固定上游 `packages/editor/src/vendor/open-knowledge/app/src/comments/CommentsPanel.tsx:19–34` 仅在 ready 时提供空态，`CommentListPanel.tsx:245–249` 在无可见线程时展示。相邻 `app/src/locales/{en,zh-Hans}/messages.po:6819–6820` 的两种译文与新断言逐字一致。选区添加批注另有 `tests/e2e/knowledge/comments-s4.spec.ts:69–96` 的实际点击、编辑框及线程断言。
3. **修正强度。** 目标 `i18n-zh-hans.spec.ts:322–377` 仍关闭自动保存，在真实编辑器输入草稿，记录原 DOM 节点。第 354–356 行将面板可见加强为中文空态精确可见，第 364 行在设置页检查原面板对应的完整英文句子，第 375 行返回后再次确认中文精确可见。仍检查英文设置落盘、资源树和嵌入控件翻译、通知区数量、编辑器节点身份、草稿保留及原文件的 UTF-8 文本未变。没有改为宽松的任选语言、只检查容器存在或延长超时。
4. **复跑与限制。** `A/w1-alignment-02/out.log:2–7` 记录该例 11.6 秒通过。英文阶段检查挂载中的 DOM 文本，未单独证明切回知识库后英文面板的可见布局。若要扩大覆盖，可在第 365 行返回后再检查英文空态精确可见。此项不影响原有即时翻译判据。本轮未启动 Electron、切换语言或独立复跑批注操作。

### A07 / T2　会话失效后按原 Key 显式恢复正文

**通过。** `spec.md:15`、`tasks/07-tasks-visual-conflict-and-host-drafts.md:4–8,13–15,19–20` 和同名实施证据第 19–20 行区分新建主动提交、既有任务受控保存、身份隔离及未决写入查回。该用例由桌面先建好任务，再通过 Web 编辑已有正文。

1. **原失败与归因。** `A/w1-alignment-01/out.log:54–63` 只记录 120 秒超时。该轮 `artifacts/workflows-h5-navigation-T2-会话失效后按原-Key-显式恢复正文/error-context.md:12–20,133–144` 显示详情已退出，焦点在“打开任务 T2”，无“继续编辑”对话框。基点 `tests/e2e/workflows/h5-navigation.spec.ts:266–274` 在 DELETE 之前先点关闭再等“继续编辑”。按源码及终态判断，该等待与正常关闭路径冲突。日志未标出卡住的具体调用，也没有首败时的服务端写入回读，不能据此断言当时已保存成功。
2. **真实保存路径。** `plugins/tasks/src/ui/TaskEditor.tsx:1566–1575,1731–1733,581–593` 将离开正文字段组的普通失焦送入保存。关闭按钮见同目录 `TaskDetail.tsx:235`，经 `TasksModule.tsx:207,644–662,1497`、`detail-draft.ts:85–102` 进入 `TaskEditor.tsx:622–633` 的离开与提交检查。正常可写且无冲突的已有任务没有必经的“继续编辑”弹窗。原步骤可能先消耗本应留在浏览器的草稿。
3. **修正后的完整顺序。** `h5-navigation.spec.ts:15–36,260–303` 使用真实桌面 Host、网页密钥及同一任务 URL。填写正文后新增“编辑中”和编辑器聚焦两项前置断言，保持聚焦通过共享会话的 HTTP 请求使会话失效，仍要求 204 和登录入口出现。`packages/kernel/src/server/public-web-session-http.ts:108–115` 与 `web-sessions.ts:134–138` 对真实会话执行撤销。没有伪造登录页、直接写浏览器存储或模拟恢复结果。
4. **身份与写入结果。** `web-sessions.ts:200` 将主体绑定密钥 ID，`public-web-session-http.ts:129–131` 用资料库实例及主体派生草稿作用域。`packages/workbench/src/state/browser-drafts.ts:7–27` 再按资料库和资源隔离。`TaskEditor.tsx:262,537–541,575–580,683–719,1530–1555,1653–1658,1705–1707` 分开本地暂存、核对最新版本和恢复。测试保留另一把 Key 只能读到原正文且无核对入口的检查，增加原 Key 恢复前仍显示初始正文、核对入口可见的检查，随后显式核对并恢复，最终从桌面 `tasks.read` 比较原版本与原正文。正常自动保存导致版本前进、跨身份出现恢复入口或恢复时直接提交都不能满足这组断言。
5. **复跑与限制。** `A/w1-alignment-02/out.log:5` 记录该例 13.8 秒通过。首轮第 11、13 行还记录独立失焦保存与撤权拒写通过，对应 `tasks-layout.spec.ts:1431–1461` 和 `alignment-workbench.spec.ts:219–237`。此 T2 场景在提交前失效，原 Key 指登录身份。未制造响应丢失，不能据此宣称验证了在途 `intentKey` 回执分支。两处初始正文使用包含匹配，若需排除新旧文本并存，可补对草稿标记的反向断言。本轮未启动 Web 服务或浏览器，未另行重放会话故障。

## 证据边界与交付

首轮 `A/w1-alignment-01/out.log:2,60–63` 为单 worker、11 例中 9 通过 2 失败。复跑 `A/w1-alignment-02/out.log:2–7` 仅这 2 例，单 worker、2 通过，合计 27.5 秒。两份日志均未提供可独立核验的构建 SHA，未将结果扩大为目标提交 11 例全量重跑。两次测试修改均未改产品源码，后续提交也未改这两份 spec。

本轮仅读取固定 Git 对象、任务资料和既有日志，完成目录与清单字节比对。未派发、未启动验证、未执行提交，整合检出 HEAD 复查仍为 `cfcd785d1`，未触碰并行工作区改动。唯一交付物为本报告。

APPROVE
