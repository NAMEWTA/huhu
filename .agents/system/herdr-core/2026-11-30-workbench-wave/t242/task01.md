# task01.md #18 M0 基线、合同与复刻冻结

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t242
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t242
- 当前任务 — task01.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report01.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/tasks/M00-baseline.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M00-baseline.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge（分支 wave/knowledge）
- 接续依据 — 无

## 目标与输入

实现 #18 M0（见票据与 spec.md 所列小节）：把合同落成可编码形式（建议在 `packages/contracts` 或规格指定位置定义 Source/Revision/Evidence/Claim/Scope/Publication、统一读 DTO、`knowledge.*`/`memory.*`/`wiki.*` 能力名与 schema、`ref@revision` 编码与往返测试、错误 reason、freshness/coverage 字段），复刻台账 R16-a..i 登记到 docs/upstream/ledger.md，三份 prompt 与 cell12 常量按原文复制进 prompts/（来源 /home/wta/projects/huhu/temp/sources/claude-quickstarts knowledge-wiki，固定 4a4224bd）。冻结评测语料与 BM25 对照。两个探针：(1) 在 Electron utilityProcess 载入候选向量扩展（参考 /home/wta/projects/huhu/temp/sources/sqlite-vec）并查回已知向量；(2) 影子历史按路径清除两种方式与中断恢复比较并定案留测试。探针可写成脚本/单测，持 verify.lock 运行（Electron 用 xvfb-run，进程须退出无残留）。后续票 M1–M3 将由你继续，合同要可直接被它们使用。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M00-baseline/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t242
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report01.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```
