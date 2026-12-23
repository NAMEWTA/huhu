# A12 第七轮回执 · 原只读目录恢复

2026-12-23，t1gw，Windows x64 / NTFS，Node v24.21.0，Vitest 3.2.7。

**5 个定向文件，92 项通过，0 项失败，4 项平台跳过，32 项筛选未选中。** 按每个文件最后一次运行汇总。所有轮次和首败均见下表，结论只覆盖已运行场景。

## 提交与范围

- 分支 `feat/a12-restricted-search-and-read-models`，检出 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`，开始时干净。核过 hc、topic、manifest、根 AGENTS、A12、K09 等原条款、t1hp/report04 与 t1hr/report02。按 dev-build、dev-debug、dev-tdd 先复现，再核对回归来源与防错位置。`f8ded41af28a91cd97f42f462066c60e561d04e4` 至本轮起点的 Vault、Kernel 和 Engine 源码无差异。
- 单亲提交 `7004475a1321d7a0e2d7995918c49f365c9dc916`，父提交 `531d26c63b48ca8096bf6e5ee3c20b880aa52694`，树 `0c23f41a5bb79c2953303aeab5e161ba843f8013`。核对暂存清单、暂存树及提交树，提交前后 diff --check 通过。改动统计按新增、删除和路径列出。
- 76　2　packages/kernel/test/index-health.test.ts
- 53　3　packages/vault/src/index/vault-index.ts
- 281　0　packages/vault/test/index-root.test.ts

### S4 证据与修复依据

1. 01 在真实只读 A、B 和入口目录联接上，先成功建 A，切 B 由轮询识别，再恢复原 A。verify 摘要已取得，仅 same.md 正文 openSync 注入一次 EBUSY。实际恢复回调返回 true，隔离解除，下一次无改动轮询仍无第二次构建，alphaword 结果为空。02 在注册的 health.run 中复现 index 子项误报 ok，文字为“已索引 1 个文件”。03 扩展场景有 9 例在旧实现失败，稳定首建部分成功及其他对照通过。
2. 原构建允许部分成功。恢复沿用此结果后，索引和监听同时推进代次，静默时不再刷新。本次仅在 VaultIndex 内区分内容发布代次和监听共享快照确认代次。恢复构建结束、脏路径补刷和目录实例复核后仍有失败项，则保留隔离并返回 false。沿用现有 rootUnavailable 告警和 watcher.restore 拒绝推进基线的逻辑。未改健康契约、启动接线、轮询间隔、订阅或手动能力。
3. 只保留失败路径及对应快照证据。下一次原轮询可补建一次，同代次无变化时继续核对摘要但不再开读正文构建，也不推进树版本。失败项的身份、修订、大小或可比摘要变化后才重新尝试，快照缺项须另查实际目录项。成功、换代或关闭清除记录。手动重建可独立恢复，监听随后仍要完成自身对账。普通首建保留部分成功与按路径补刷。
4. 04–05 是首次修复复验。06–10 在提交前最终格式化差异上串行执行。核对一次失败后静默补齐、反复失败限次、摘要读暂缺、确认删除、同实例同尺寸同修订改写、取消、再次换根、补建中关闭、先手动恢复和普通部分首建。检查正文、标题、标签、反链、计数、A/B 隔离、无伪造事件、只读标志和文件字节。健康按 index 子项核对，缺项时保持 warning，成功后转 ok，未借缓存写失败或清理状态代报。另覆盖 S8 取消、监听和普通重建。

## 命令和原始记录

原件 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r7/`。PowerShell 中 `$prog` 指向 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program`，PATH 前置 `$prog/bin`，TEMP/TMP 指向 `D:/Document/code/huhu/temp/win-tmp`。以下前缀加各行参数，每次一个文件。skipped 包括按名称筛选未选中的用例。

`node "$prog/with-verify-slot.mjs" -- pnpm --config.verify-deps-before-run=false exec vitest run`

| 原件 | 文件与筛选 | Vitest | 退出码 |
| --- | --- | --- | --- |
| `01-red.log` | `packages/vault/test/index-root.test.ts -t '原目录回归后一次正文忙'` | 1 failed  /  18 skipped (19) | 1 |
| `02-health-red.log` | `packages/kernel/test/index-health.test.ts -t '正文缺项'` | 2 failed  /  10 skipped (12) | 1 |
| `03-cases-red.log` | `packages/vault/test/index-root.test.ts -t 'S4'` | 9 failed  /  19 passed (28) | 1 |
| `04-recovery.log` | `packages/vault/test/index-root.test.ts` | 28 passed (28) | 0 |
| `05-health.log` | `packages/kernel/test/index-health.test.ts` | 12 passed (12) | 0 |
| `06-final-root.log` | `packages/vault/test/index-root.test.ts` | 30 passed (30) | 0 |
| `07-final-health.log` | `packages/kernel/test/index-health.test.ts` | 12 passed (12) | 0 |
| `08-index.log` | `packages/vault/test/vault-index.test.ts` | 29 passed  /  1 skipped (30) | 0 |
| `09-watcher.log` | `packages/vault/test/watcher.test.ts` | 17 passed  /  3 skipped (20) | 0 |
| `10-cancel.log` | `packages/vault/test/storage-recovery-matrix.test.ts -t 'S[48]'` | 4 passed  /  32 skipped (36) | 0 |

08 跳过 Windows 无文件符号链接权限的用例，目录联接恢复测试已实跑。09 跳过两项 Linux 专用订阅用例和一项 Windows 排除的自写回声用例。10 仅选 S4/S8，另 32 项未选。原件保留 Vitest workspace 与 Windows 启动器的提示。

格式原件 fmt-S4.log。相同前缀将 vitest run 分别替换为 oxfmt、oxfmt --check，参数均为 `packages/vault/src/index/vault-index.ts packages/vault/test/index-root.test.ts packages/kernel/test/index-health.test.ts`，退出码均为 0。逐次启动前复测物理内存与 C、D 卷，日志头最低可用分别为 33.82、43.97、247.04 GiB。NTFS 不提供 inode 用量，运行期抽查见 monitor-*.log。未新增检出或会话。

## 边界与暂停

持续失败且静默补建也失败后，若只解除占用、文件证据不变，需明确手动重建或重开。现有 verify 快照仍有摘要读取成本，未做性能采样。故障由合成文件和开读注入触发，未实测真实 Windows 占用、跨平台原生监听续订、整机重启或断电。逐次目录复核不能排除两次系统调用之间被替换又换回。未运行 E2E、截图、构建、全仓检查或完整套件。未派发、切分支、合并、推送，未修改其他检出源码。按用户要求到本单提交与回执后暂停，无本轮在途验证。
