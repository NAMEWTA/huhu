# task05.md 修复 #20 回归，然后 #20 09 CLI、MCP、获邀 Web

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t243
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t243
- 当前任务 — task05.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report05.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/tasks/09-client-journey.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/09-client-journey.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote（分支 wave/remote）
- 接续依据 — report04.md（#20 05–07 已交回）

## 目标与输入

第一步（修复）：Lead 在 main@ae25366e 运行 E2E 失败：(a) /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-3-11.log：tests/e2e/ssh/host-records.spec.ts:232「SSH 保存版本、保持编辑失败草稿、复制与显式修改认证补丁」；(b) /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-3-12.log：tests/e2e/ssh/trust.spec.ts:331「A03 快连空密码在核对指纹后询问，结束时回收临时终端及连接」(toContainText 元素未找到)。输出在 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/e2e-3-11、e2e-3-12。(c) 独立审查 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/review/t245-review01.md 的 P2：tests/e2e/ssh/settings.spec.ts:538「H10.2」仍点击已删除的“本地终端”并引用 localShell，按 #20 02 移除这段并保持其余断言。注意：t245 已在 wave/ux 修正 public-resources.engine.test.ts 中 04 的两项旧断言（7325841a，已在 main）。修复提交并在 04/02 报告追加。
第二步：#20 09 依赖 08（已在 main，b43de88b 等）。开始 09 前在 wave-remote 执行 `git merge --no-edit main`。若因同检出 t244 的未提交文件（目前 plugins/tasks/src/ui/TaskEditor.tsx 等）而中止，先做不依赖 08 的部分，并回告 Lead；不要动 t244 的文件。然后实现 #20 09（见票据）：B02、F01、F02、F06–F08，复用前置票领域实现，CLI/MCP 用真实协议客户端，获邀 Web 的文件边界。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t243
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report05.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```
