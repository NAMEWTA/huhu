# task02.md · P01 01-baseline-and-invariants

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/manifest.tsv
- terminal_address — t2rp
- 身份核对 — wta-ubuntu 默认 Core，HC_TERMINAL_ID=t2rp
- 当前任务 — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rp/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rp/report02.md
- 业务票据 — [P01](../../../../dev/changes/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants.md)，用 /home/wta/projects/huhu/.agents/dev/changes/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants.md。业务验收由 Lead 写 /home/wta/projects/huhu/.agents/dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md。
- Lead 回告方式 — 外部 Lead 回读本目录及终端，发布后在本终端回告回执绝对路径
- 工作目录 — /home/wta/projects/huhu
- 接续 — task01.md 和 report01.md 万篇采样代码已交回，主检出目前 c7c9813e7。

## 目标、边界与验收

用户已授权完整实施并确认 P7，按照 AGENTS.md、原票和所在 Change 规格、2026-12-13-program-system-alignment/plan.md 交付。读取本地项目和相关参考，复用现有实现，未发布不做兼容。若涉及前端先依项目 zh-modern-web-guidance 做 search 和 retrieve。保持 P7 原型字节不动，保留既有产品权限。先确认基线、原实现及断言。开工主干 429675fd3。
准备 P01 的 P03 空回执路径真实度量和正确性否决用例。读取 tasks/03-vault-watch-receipts.md 与 validation.md。仅新增 packages/vault/test/watch-receipts-perf.test.ts（辅助文件可用同目录 watch-receipts-fixture.ts），为 Lead 提供可复用的 A/A 与 AB/BA 测量及执行说明。在实际 watcher 入口统计原实现空回执 1/8/32 MiB 外写分类读取字节、壁钟、事件时序和版本回读，分别测回执有效/过期、同路径多次自写与覆盖、删除重建、跨批改名。复用原有 watcher.test.ts 的成熟方法，验证回归不重复和不漏发。对照需要的较重采样由显式环境开关触发，常规单测不依赖性能或 A/B 探针，不用人为等待或放宽断言。不得更改产品、已交付的万篇文件和其他文件。不要做启动分支改造。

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
