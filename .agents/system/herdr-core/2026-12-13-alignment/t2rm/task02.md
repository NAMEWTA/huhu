# task02.md · W03 03-wiki-pages

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/manifest.tsv
- terminal_address — t2rm
- 身份核对 — wta-ubuntu 默认 Core，HC_TERMINAL_ID=t2rm
- 当前任务 — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/report02.md
- 业务票据 — [W03](../../../../dev/changes/2026-12-12-markdown-wiki-memory/tasks/03-wiki-pages.md)，用 /home/wta/projects/huhu/.agents/dev/worktree/alignment-wiki/.agents/dev/changes/2026-12-12-markdown-wiki-memory/tasks/03-wiki-pages.md。业务验收由 Lead 写 /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md。
- Lead 回告方式 — 外部 Lead 回读本目录及终端，发布后在本终端回告回执绝对路径
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/alignment-wiki
- 接续 — 同会话 task01.md / report01.md 已交回 W02，继续同一工作区，保留 W01/W02 未提交成果。

## 目标、边界与验收

用户已授权完整实施并确认 P7，按照 AGENTS.md、原票和所在 Change 规格、2026-12-13-program-system-alignment/plan.md 交付。读取本地项目和相关参考，复用现有实现，未发布不做兼容。若涉及前端先依项目 zh-modern-web-guidance 做 search 和 retrieve。保持 P7 原型字节不动，保留既有产品权限。先确认基线、原实现及断言。开工主干 429675fd3。
实施 W03 可编辑 Markdown 记忆与修订及故障恢复，按 S2、S5 及原票提交产品和测试。独占 packages/contracts/src/kinds、packages/vault/src/semantic/repository.ts、Notes 的 knowledge/{catalog,memory,publication,evidence-filter}、wiki/{store,compiler}、新增的文档与修订实现及相关测试、tests/e2e/knowledge/unified-recall.spec.ts。沿用 W01 无向量接口，W01 尚在同检出实施，勿动它的召回、检索、模型、设置、UI 和对应测试文件。wiki/read.ts 等 W01 回执在共享根 t2rk/report01.md 已存在后方可编辑，先做其他部分，交付时仍无回执则明确列出余项。额外必需调用方仅在无其他写者时修改，切勿覆盖他人修改。不得篡改旧档案、历史证据和业务验收。

禁止另开 agent、调用其他 worker、改检出或分支、提交、推送、动用用户资料及更改他人文件。只在所列工作目录写本任务文件。无需运行附件，交付源码及适用单测、E2E spec，阅读差异自检，列明 Lead 应测命令和未验证项。当前 Lead 独占验证名额，不运行任何测试、构建、安装、项目检查或服务器。前端指南工具可在 /tmp 下运行。不要等待验证额度。遵守同一 Bug 两次修复未果须交回的团队约定。

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。以目标机器及连接上下文核对自身 `HC_TERMINAL_ID`。manifest 的 `terminal_address`、`task`、`status` 分别记录执行者地址、当前文件名、当前状态。
2. 先查准确的报告路径。已有身份匹配的终稿则仅回告路径；报告身份不符时停止并说明。无终稿时，只有 manifest 当前行匹配且为 `active` 才开始。指针过期或身份不符时交回 Lead，清单由 Lead 维护。
3. 一个终端同时执行一项任务。同一任务的重复消息接续原执行。上下文丢失时先查已有产物与实际动作；无法核对旧执行是否结束或动作是否发生时交回 Lead。
4. 在给定范围内写产物并验证。交回实际版本、工作目录、命令、观察和限制；短结果可用终端，需留的观察和原件写指定临时目录，先写完再发布回执。只有 Lead 或指定的唯一写入者维护业务验收报告，其他 worker 不改它。保留 topic、manifest、task、其他回执和 Lead 确认部分。
5. 按下方格式完成回执。完成派发填 `done`，不能继续填 `blocked` 并说明障碍。先写完整临时稿并核对身份，用不覆盖目标的方式发布终稿。文件已存在时保留并核对身份。
6. 终稿发布后回告报告绝对路径。Core 来信有 `reach` 时按其地址回告，否则按上面的 Lead 回告方式处理。回告后等待 Lead 派发下一项。读取、核对或写入失败时说明实际任务、原因和已有产物。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — <Lead 侧绝对路径>
- terminal_address — <Lead 侧真实完整地址>
- task — <task01.md>
- 任务文件 — <worker 侧绝对路径>
- 回执文件 — <worker 侧绝对路径>
- 业务验收报告 — <原票同名 Markdown 的位置，或无>
- 执行结果 — <done 或 blocked，worker 交回不代表验收>

## 成果与运行指针

<列出交付位置、工作目录、版本或提交依据。注明观察从终端交回还是保存到 Lead 可读的临时位置。不复制业务验收正文或原件。>

## 阻碍与接续

<无阻碍写无；否则给出阻碍、已完成部分、待查动作及恢复条件。>

## Lead 验收

<worker 留空。Lead 更新原业务验收报告后，追加清单决定、报告指针与后续安排，不改执行部分。>
```
