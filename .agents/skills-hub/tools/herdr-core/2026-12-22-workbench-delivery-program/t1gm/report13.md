APPROVE

# A08 收口独立复核

Windows · t1gm / task13.md · t1gp / wt-slot-2 · `feat/a08-ledger-undo-derived-index`

对照 t1gm/report12.md、t1gp/task13.md 与 t1gp/report13.md，审查 `479b1772959e34573076fc10bafa800e4844c2a4..764c47ca002508e2fb77cd7f4718bbe8fe0e6fd0`。行号均指目标提交。账本 UI 路径相对 `plugins/ledger/src/ui/`。

**结论**　上轮 1 个 Major、2 个 Minor 的原始反例均已关闭。当前工作台调用路径未发现阻断合入的问题。另有一个手动写缓存与在途请求交错的非阻断边界，见下文。

## 规格复核

### Major 已关闭 · 同一连接在三项授权重新读全后恢复原键核查

- `deletion-connection.ts:10–34,36–63` 统一查询键和授权条件。插件须启用且 active，原库 ID 相同且可写，当前连接代次的目录须含 list、previewBatch 和 confirmBatch。`record-deletion.tsx:126–139,189–222,400–416,467–481` 对每次独立拒绝新建读取记录。稳定连接下，只有当前三个精确查询对象均出现拒绝后发起的 fetch 和非手动 success，且授权内容合格，才清除历史拒绝并独立核权。核权通过后才 GET 原键。真实离线再上线、主流重连和插件重新启用仍走既有恢复路径。
- 独立使用 QueryObserver 和 refetchQueries 分别注入只读、缺删除权限、原键 GET 返回 PERMISSION_DENIED。三组均先挂起拒绝前发出的目录请求。原成功缓存、旧请求迟到、仅两项重读、手动写回目录、另一连接代次的成功目录，均未触发核权或 GET。点击复核、切库、关窗和推进 30 秒均未越过保护。当前目录重新读取成功后，每组只追加一轮三项独立核权和一次原键 GET。匹配 completed 后两类退出均放行，账本业务 list、preview、confirm 各 1 次。
- 另测已成功的证据被手动写回覆盖，需要重读该项。三项齐全但独立核权再次拒绝时，新增 GET 为 0。第二次拒绝后只刷新两项仍被拦截，三项重新读全才恢复，未复用前轮证据。对应插件测试 `plugins/ledger/test/record-deletion.test.tsx:701–768`。

### Minor 1 已关闭 · Web 重同步不重开预算

- `record-deletion.tsx:196–222,387–416,423–465` 将明确失权与缓存暂缺分开。暂缺保留重试进度，到期只记录一次待补执行，未到期不提前请求。单次核权及查回仍共用 5 秒上限。
- jsdom、React 和 TanStack Query 探针中，持续 accepted 的首轮 30 秒共 4 次 GET。按工作台 Web resync 的清理条件移除 vault.info，重新渲染并读回同值，连续两轮各推进 30 秒，累计 GET 仍为 4、4。普通缓存成功未重置次数。另测两类退出各主动查回一次，之后无新增自动 GET。
- 分别在 1、2、4 秒重试到期前 1 ms 移除库信息，跨过截止点后恢复，每轮只补查一次，累计 GET 依次为 2、3、4。再推进 30 秒仍为 4。对应工作台测试 `packages/workbench-app/test/ledger-deletion-connection.test.tsx:448–472` 和插件测试 770–790 行。

### Minor 2 已关闭 · 终态严格核对能力名

- `record-deletion.tsx:439–458,469–473,487–496` 在核对绑定、尝试、原目标和取消信号后，仅向终态处理传入能力名严格等于 `ledger.records.confirmBatch` 的回执。
- 独立测试 completed、failed 分别缺字段或携带其他能力名的四种组合。切库、关窗均拒绝，原键保留，重复单删及批量删除仍受阻。匹配 failed 显示原失败原因，本次退出拒绝，随后双放行。匹配 completed 的成功路径在三组授权恢复中通过。插件测试 792–826 行补缺字段负例并保留能力错配、超时与无效输出检查，已核对终态成功和失败样本。

## 非阻断边界

`record-deletion.tsx:132–136` 在收到手动 success 时会删除同一查询的 fetching 标记。额外探针在拒绝后发起全部三项真实读取，前两项完成，目录仍在途时对同一目录键调用 setQueryData，随后放行该次真实目录响应。事件顺序为 fetch → 手动 success → 非手动 success。最终三项可用，但未触发独立核权，退出继续被拒，再单独重读一次目录即可完成。未误放行，未补写。

检索工作台、应用和插件生产调用方，未找到对这三个授权键的手动写回。`packages/workbench/src/engine-client/query.ts:70–105` 在已有请求结束后安排刷新。该交错仅在人工注入下复现，故不阻断当前交付。若后续加入授权缓存手动写入，建议分开记录在途读取和已完成证据，手动写回不能作为成功证据，也不应抹掉仍在途的真实读取，补测上述顺序。

## 规范与既有保障

- HEAD、直接父提交和合并基点均准确，提交树为 `5aea5717f0780c068529bfd12922f9a6417ce6b5`。增量严格限于 `plugins/ledger/src/ui/deletion-connection.ts`、`plugins/ledger/src/ui/record-deletion.tsx`、`plugins/ledger/test/record-deletion.test.tsx`、`packages/workbench-app/test/ledger-deletion-connection.test.tsx`，合计 +212 / −36。增量和整条分支 git diff --check 通过，无新增兼容别名、any 类型或 TODO。被审检出干净。
- 独立复查桌面断线空档、两类并发退出、A2 接手与 A1 迟到，以及 Web A → B → A 三轮通知树重建。旧请求中止，B 不受 A 阻挡，A 返回时获准前后各仅 1 个复核按钮，原键由当前客户端查回，终态后按钮消失。断连恢复前后的批量预览和冻结确认均受阻，5 次读取均为原键，确认写仅 1 次。写后未新建临时流。
- 复测壁钟 ±10 秒、第 4 秒撤销、暂停 9 秒后取消退出及 4999/5000 ms 边界。两类知识库事件引发的写前 resync 均按原截止时间确认 1 次。停用、撤权、只读、错库、超时均零写。撤销后提示活动项清除，同步关闭事件流未新增重连定时器。
- 与既有通过版本比较，Q8-A 引擎、shared 目录、派生索引及七类存储故障测试、共享客户端 closed 复检及其测试无差异。本轮亦未改常驻接线、Records、贡献入口、文档或 E2E。存储故障、目录归属和 E2E 沿用原审查与差异核对，未重跑。

## 证据边界

使用 git status --short --branch、git rev-parse、git show、git merge-base、git diff、git grep 核对。独立探针通过 `node <程序目录>/with-verify-slot.mjs -- node -` 串行执行，内存转译目标源码，使用实际 EngineClient、EventStream、退出注册表、查询缓存和观察者。独立提示与重同步探针使用 jsdom、React、Sonner，简化宿主和按钮，模拟网络、事件、时钟及授权结果。未访问用户账本。提示探针有简化按钮透传 controlSize 的 React 警告及启动器 DEP0190 提示，未影响上述断言。探针均已结束。

实施者记录基线新增用例首轮插件 5 例失败、工作台 1 例失败，最终定向 Vitest 为 57/57 和 15/15，0 失败、0 跳过，4 文件 Oxlint 零诊断。本轮未独立重跑 Vitest、lint、E2E、构建、全仓检查或真实宿主。退出结果仅对应工作台协议。未修改源码、测试及项目文档，未提交、合并或派发。

## Lead 验收

- 2026-12-23：采纳 `APPROVE` 结论（前轮 1 Major + 2 Minor 全部闭环，非阻断缓存交错边界已记录）。执行 `feat/a08-ledger-undo-derived-index`（`764c47ca002508e2fb77cd7f4718bbe8fe0e6fd0`）双亲合并入 `feat/workbench-delivery-integration`，并由 Lead 复核合并后 `workbench-plugin-filter.test.tsx` 与 `ledger-deletion-connection.test.tsx`。
