# task04.md 修正 public-resources 两例回归，然后独立审查已交付票

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t245
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t245
- 当前任务 — task04.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report04.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/tasks/04-password-route.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/evidences/04-password-route.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux（分支 wave/ux）
- 接续依据 — report03.md

## 目标与输入

第一步：你在 report03 发现 `plugins/ssh/test/public-resources.engine.test.ts` 中两例“已认证连接在路由变化后关闭”的断言在 6811b929 基线即失败，来源是 #20 04 的新语义（路由修订后按逐跳绑定处理连接）。请对照 #20 spec/04 票与 04 的实施记录判断：若是旧断言，按新语义更新；若是产品缺陷，修复。在 wave-ux 提交 fix/test(ssh): ... (#20 04)，并在 04 报告“实施记录”追加一段说明（保留已有内容）。
第二步（只读审查，不改代码）：对 main（/home/wta/projects/huhu）上已合入的 #18 M1–M4、#19 02–04、#20 02 做两轴审查：(a) 对照各票验收与 spec；(b) 项目规范——不做兼容（旧代码/别名/迁移是否残留）、复用来源记录、宿主接口、安全（凭据、授权绕过、路径穿越）。只报告有证据的真实缺陷，按严重度排序，附文件:行号与失败场景。写到 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/review/t245-review01.md，并在回执给出路径。不审你自己实现的 U06/U08/#20 08。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/04-password-route/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report04.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```
