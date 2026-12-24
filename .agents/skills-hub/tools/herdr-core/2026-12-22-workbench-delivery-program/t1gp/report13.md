# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task13.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task13.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report13.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\08-ledger-cross-page-undo-and-q8a-derived-index.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

Windows，`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，`feat/a08-ledger-undo-derived-index`。已逐项修复 [t1gm/report12.md](../t1gm/report12.md) 的 1 个 Major 与 2 个 Minor，待独立复核与 Lead 验收。

- 父提交 `479b1772959e34573076fc10bafa800e4844c2a4`，追加提交 `764c47ca002508e2fb77cd7f4718bbe8fe0e6fd0`。暂存树与提交树均为 `5aea5717f0780c068529bfd12922f9a6417ce6b5`。仅变更授权的 4 个文件，+212 / −36。未更改 workbench.tsx、Records.tsx、index.tsx、引擎、共享客户端或存储。未合并、推送或改写历史。
- 入口包括未决单删的常驻提示、流水页复核、关窗与切库。输入沿用当前绑定的主体、原库、连接代次和原 intentKey。复核只读授权和原键回执，期间继续拦截重复删除，不重做预览或确认写。完成前执行了 zh-modern-web-guidance 的 search 与 retrieve，复用现有 QueryCache 订阅、绑定校验、核权函数和定时器，未增加宿主接口或依赖。

### 逐项修复与证据

1. **Major，同一连接解除历史拒绝。** `plugins/ledger/src/ui/deletion-connection.ts:36–53` 统一三项查询键。`plugins/ledger/src/ui/record-deletion.tsx:126–141、189–222、401–482` 在每次独立拒绝后，按当前查询对象记录新发起并成功完成的读取。只有插件已启用且运行、原库可写、当前连接的能力目录具备 list / previewBatch / confirmBatch，且三项均有拒绝后的新证据，才恢复一次独立核权。该次通过后才 GET 原键。旧缓存、拒绝前请求的迟到响应、手动写回和仅两项刷新均不能解除拒绝。
   - `plugins/ledger/test/record-deletion.test.tsx:701` 使用真实 QueryObserver 与 refetchQueries，分别注入只读、缺确认权限、原键 GET 返回 PERMISSION_DENIED。主连接保持健康，缓存保持 success，无离线、重连或插件事件。证据不全时点击、两类退出及推进 30 秒均没有追加核权或 GET。三项读全后自动核权一次，按钮与两类退出只核对原键。匹配的 completed 清除目标，关窗和切库均放行。业务侧 list、preview、confirm 各 1 次。
2. **Minor 1，Web 重同步沿用自动重试额度。** 缓存暂缺保留重试进度，明确失权或断连才停止当前尝试并等待恢复。定时器在暂缺期间到期时，恢复后只执行已到期的那一次。`packages/workbench-app/test/ledger-deletion-connection.test.tsx:448` 从实际工作台行菜单发起，持续未决 30 秒共 4 次 GET。两轮主流 resync 都触发 vault.info 重读，同值恢复后各推进 30 秒，累计 GET 均为 4。手动第 5 次完成，确认写仍为 1 次。`plugins/ledger/test/record-deletion.test.tsx:770` 另测中途暂缺跨过首次重试，恢复后第 1999 ms 仍为 2 次，第 2000 ms 为 3 次，最终仍为 4 次。
3. **Minor 2，终态严格匹配能力。** `record-deletion.tsx:473` 仅接纳 `capability === "ledger.records.confirmBatch"` 的回执。插件测试第 792、806 行覆盖 completed 和 failed 缺字段、能力错配、未命中、无效输出与超时。缺字段时保留目标、删除拦截和退出保护，只有匹配的终态可以解除。已同步补全成功和明确失败样本的能力名。

### 定向验证

在指定基线加新增测试后首次复现，插件 51 通过、5 失败，工作台 14 通过、1 失败。三种授权恢复场景的核权次数期望 3、实际 2，两个缺字段终态误放行退出，Web 首轮重同步后 GET 期望 4、实际 8。修复后先通过 56 + 15 例，补充暂缺期间重试到期和手动写回缓存的断言后重新执行以下全部检查。

最终验证基于提交 `764c47ca0` 对应工作区差异。使用全机互斥锁逐项串行执行，PATH 前置程序 bin，TEMP 和 TMP 为 `D:\Document\code\huhu\temp\win-tmp`，GIT_CEILING_DIRECTORIES 为 `D:\Document\code\huhu\temp`。每项前检查物理内存及 C、D 卷。末轮四项启动前可用内存 33.64–33.70 GiB，C 盘可用 43.02 GiB、使用 81.88%，D 盘可用 249.30 GiB、使用 73.23%。NTFS 的 df -i 无 inode 用量。

```text
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxfmt --write packages/workbench-app/test/ledger-deletion-connection.test.tsx plugins/ledger/src/ui/deletion-connection.ts plugins/ledger/src/ui/record-deletion.tsx plugins/ledger/test/record-deletion.test.tsx
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxlint -c oxlint.json packages/workbench-app/test/ledger-deletion-connection.test.tsx plugins/ledger/src/ui/deletion-connection.ts plugins/ledger/src/ui/record-deletion.tsx plugins/ledger/test/record-deletion.test.tsx
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/ledger/test/record-deletion.test.tsx
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run packages/workbench-app/test/ledger-deletion-connection.test.tsx
git diff --check
git diff --cached --check
git diff HEAD^ HEAD --check
git status --short --branch
```

| 最终检查 | 结果 |
| --- | --- |
| oxfmt --write、oxlint -c oxlint.json | 4 文件，均退出 0，Oxlint 零诊断 |
| record-deletion.test.tsx | 57/57 通过 |
| ledger-deletion-connection.test.tsx | 15/15 通过 |
| 合计 | 72 通过，0 失败，0 跳过，0 运行中 |
| 提交与工作区 | 暂存、提交增量及工作区空白检查通过，提交后 git status --short 为空 |

非失败提示为 Vitest workspace 弃用与 Node DEP0190。未发现本任务验证进程遗留，已清理本轮指南临时文件。

## 阻碍与接续

- 无定向验证阻碍。测试使用 Windows jsdom、可控时钟和网络夹具，覆盖工作台退出协议。未实际启动桌面宿主、登录真实 Web 会话或访问用户账本。
- 按派发范围未运行 E2E、全量测试、构建、打包、typecheck、全仓 lint、knip 或视觉取证。Q8-A 及 7 类存储故障未改动、未重跑。留给 Lead 整合验收的 `tests/e2e/workflows/ledger-ux10.spec.ts` 场景包括切知识库第 4 秒撤销、首页到期只删原流水、版本冲突保留新版本、取消切库续计并撤销、关窗立即删除。
- 未编辑共享清单或业务验收报告，保留 Lead 分配的 wt-slot-2 供复审。回执同目录临时写入，校验后无覆盖原子改名并回读。

## Lead 验收

- 2026-12-23：经 `t1gm/report13.md` 独立复核 `APPROVE`，已验收合入整合线，E2E 用例（`tests/e2e/workflows/ledger-ux10.spec.ts`）纳入 Wave 1 组级门禁由 Lead 串行执行。
