APPROVE

# A05 二轮修复独立只读复审

`t1gq`（`codex-review-2`）按 `task03.md` 复审 `feat/a05-safe-master-pw-gc`，已核对首轮复审回执 `t1gq/report02.md`、实施任务 `t1gn/task05.md` 和回执 `t1gn/report05.md`。

比较 `9327d60c97191208b232e97d261d99f5340505e5..75524269460ca10585619eef45ae0996de00375f`，基准为直接父提交和合并基点。7 个文件，+142 / −26。下列行号均指目标提交。

**S1、S3、S4 已关闭，S2、N1、N2 维持关闭。本轮未发现新增 Blocker、Major 或 Minor，未发现 K03 削弱。**

## 规格

### S1　跨环境导出租约已关闭

- `plugins/safe/src/engine/export-lease.ts:10-32,51-67,71-98` 从 os.userInfo().homedir 的真实路径选取平台缓存目录，按真实库根摘要分隔。创建前排除库内路径，逐级检查现有目录、链接和写入及遍历权限。账户查询、路径或权限检查抛错时，读者停止登记，写者保守保留。只有 PID 探测明确返回 ESRCH 才清理过期租约。释放时只移除自己的租约并尝试非递归删除空子目录。
- `plugins/safe/src/engine/store.ts:171-187,489-515` 保持按文件服务排队，选取快照前登记租约，发布后先查导出占用再执行回收。当前清单、Git / 同步留存、硬链接和对象归属检查均保留。
- Windows 只读探针提取目标提交的 leaseDirectory，在同一真实根上同时改写探针进程的 TEMP、TMP、TMPDIR、HOME、USERPROFILE，结果 `samePath=true`。模拟主目录位于库内、账户查询失败、目录项非目录、权限拒绝，四项均拒绝。未创建真实租约。
- `plugins/safe/test/safe.test.ts:535-576,597-623` 给独立子进程设置五个不同的库外目录，核对租约 PID、发布 v2 时保留 v1、释放后移除空目录及发布 v3 后回收。`plugins/safe/test/export-reader.ts:9-23` 确实在恢复后从磁盘重读 v1 并核对 SHA-256。另有实际链接或 Windows junction 指向库内的拒绝用例。

### S3　待决摘要和工作缓冲区清零已关闭

`plugins/safe/src/ui/clipboard-proof.ts:7-43` 在调用摘要接口后立即擦除编码和拼接缓冲区，计算期间中止或失败会清盐。`plugins/safe/src/ui/PersonalWorkspace.tsx:816-817,902-929,942-948` 通过一次性中止监听清理尚未移交的结果，写入拒权也经 finally 触发。成功移交后由组件在替换或卸载时清理。

独立内存探针提取目标 act 与摘要函数，使用合成数据和可控写入及摘要回执。四个场景中，两份编码工作缓冲区在摘要返回前均已归零。

| 场景 | 实测结果 |
| --- | --- |
| 写入待决时锁定 | 放行写入前 48 字节全零，未交付 |
| 写入被拒 | 返回 NotAllowedError，48 字节全零，未交付 |
| 卸载后摘要才完成 | 放行摘要前盐已归零，完成后 48 字节全零，未交付 |
| 成功对照 | 交付时 48 字节合成值均保留，调用组件清理函数后全零 |

对应组件用例见 `plugins/safe/test/personal-workspace.test.tsx:931-970`。原复制内容核对、重新授权和无 Web Crypto 降级路径保留。已按 Modern Web Guidance 复核剪贴板拒权反馈。

### S4　外壳及全局命令回执已关闭

`tests/e2e/knowledge/session-slow-bridge.ts:94-96` 返回业务数据。`tests/e2e/shell.spec.ts:1001` 仅这一行改为断言 locked 为 true 且 generation 为数字，后续草稿清敏、错误解锁及回读断言保留。与 `plugins/safe/src/engine/index.ts:90,207-209` 和 `plugins/safe/src/engine/safe.ts:287-293` 一致。其余检查 ok 的引擎测试读取外层响应。

`plugins/safe/test/personal-workspace.test.tsx:43-46,1028-1048` 明确模拟第 36 代已锁定回执，要求成功反馈恰好一次，断开后的迟到状态不再触发锁定或反馈。未补旧字段。

## 规范

改动限于 Safe 和 Lead 授权的外壳断言。原始基准 `0169d534` 的 `plugins/safe/src/engine/index.ts:138-151` 与目标第 140–153 行逐行相同。访问、reveal 前后及会话复核仍在，摘要仍禁止外部开放。未改 Mail、损坏清单指纹、队列及外壳样式，未恢复旧选择器、兼容别名或新增 any 类型、TODO。

## 验证边界

Windows 只读执行 git status、merge-base、rev-parse、diff、show、grep、行级比较和两组 Node 内存探针。git diff --check 通过。实施者报告定向单测 93/93 通过及定向 Oxlint 零诊断。本轮未独立重跑 Vitest、Playwright、类型检查、构建、真实剪贴板或跨进程发布，未在 macOS / Linux 实跑。无仍在执行的验证。

租约结论限于同一操作系统账户、共享可见缓存和 PID 空间。探针核对应用持有的缓冲区，不覆盖系统剪贴板内部存储。真实外壳及 Safe 工作流仍由 Lead 按 `t1gn/report05.md` 串行验收。

## Lead 验收

- 清单决定：`done`（独立终审 `APPROVE`，6 项问题全闭环且无 K03 削弱；A05 已双亲合入整合分支 `feat/workbench-delivery-integration`，合并提交 `1a4595a7ee4f149191b4a7150842cbf30c3ec8e2`）。
