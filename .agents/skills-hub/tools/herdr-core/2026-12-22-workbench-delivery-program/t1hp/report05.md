# t1hp · A12 S1 原生回答独立复审

**REQUEST_CHANGES，限远端原回答的确认恢复。** 本轮已堵住任务完成后沿用旧状态发送的路径。另有一项基线已有的确认缺口，远端已接收的回答可被永久标成「原请求已失效」。未发现因此重复提交。

2026-12-23 Windows。首查 `git status --short --branch`，主检出 main 领先 2，已有编排及回执改动。终端 t1hp 与 manifest 的 task05 active 相符。已核对 topic、根 AGENTS、dev-review、A12 原票 K12、[前审 S1](report01.md)、[诊断 S1](../t1hn/report03.md)和[实施单第 1 项](../t1gw/task06.md)。两轴同查 wt-slot-1 的 `f8ded41af..580de533b845ed617d5fc6dfd81cefa8fffcabf8`，单亲单提交，12 文件 +387/−19。直接调用仅取固定对象。T、H 分别指 `plugins/tasks/src/engine`、`plugins/homecli/src/engine`。

## 规格

**Major · 远端核实把问题关闭当成回答失效。** 以下为静态可达交错。

1. 原任务开放、问题有效，通过最终准入。H/remote-task-dispatch.ts:433–447,571–605 使用随包 Codex helper。H/codex-dispatch-helper.cjs:614–621 首次提交保存写入指纹，交给原请求并返回 unknown。即使首包正常，后续也要核实。
2. 保持原轮运行。原生端先后报告同一请求 resolved 和匹配的消费证据。helper:519–536,572–589 已从 questions 删除该请求，并保存签名的 `answer-ack-<指纹>`。此时 inspect 在 593–604 行因问题不在集合而返回 stale，根本到不了 614–615 行的 accepted 判断。
3. H/remote-task-dispatch.ts:529–537,571–618 未取这份回答确认，直接转交 stale。若结果先完成投递，第 579 行还会提前返回 stale。T/native-replies.ts:102–105,235–241,298–305 把它定为 expired，退出后续核实。工作台和 `tasks.reply.read` 因此可能持续显示错误终态。父提交 helper 同行、远端 569–614 行及任务侧 293–301 行已有这一行为。本轮新增的发送准入没有引入该问题。

**最小判别用例。** 沿 `plugins/homecli/test/remote-task-dispatch.test.ts:62–94,207–228` 的合成目标机，让一次 answer.submit 返回 unknown。用原机、原 worker、原内部 execution（含去掉主机前缀的 coreAddress）及原问题、replyId、答案生成匹配的签名确认，模拟问题已关闭，inspect 返回 stale。分别在原轮仍运行、finalDelivered 后核实。期望原回执和问题列表均转 accepted，acceptedAt 不变，提交一次、评论一条。错指纹或无确认不得认成功或重发。建议优先核对原回答持久凭据，区分首发前失效与发送后尚无结论。现有远端夹具对两种操作都只回传输错误，任务侧 `persistence-http.test.ts:3134–3231` 则模拟 inspect 成功，均未串起该交错。

## 规范

**本组差异通过。** 未发现新增硬性违规。上述确认问题只计入规格轴。

- 工作台 `TaskDispatchPanel.tsx:542–547,590–600,875–953` 按原运行和问题版本显示，明确提交，失联保留原回答与 replyId 核对。T/index.ts:411–435,783–794,1169–1184 核对调用身份和开放状态。T/native-replies.ts:181–221 按原执行、主体和输入指纹返回已有回执，新回答核对原会话、问题版本及选项。
- T/native-replies.ts:260–326,330–379 在评论前、占槽前、写成 sending 后复核。T/service.ts:369–373 经 task-dependencies.ts:95–97 走 verify 核盘。T/dispatch.ts:724–763,1674–1685 核对执行绑定、停止和重试。仅本次从 pending 取得槽的调用首发，恢复的 sending/unknown 只调 inspect，状态更新须匹配原条目指纹。
- H/index.ts:327–365 动态取任务服务，缺失拒发。本地 sessions.ts:1569–1632 在复核原会话、输入权后同步准入、认领意图并提交，已有意图只查证。远端在原机和执行证明核实后、machine.exec 写出前准入。正常回答仍可达。该保证止于本机提交边界，无法撤回已交给远机的请求。

**未验与风险。** 按单未派发、未跑测试或服务、未真实外发。仅静读新增七组任务用例、四组本地准入用例、远端及 live 夹具。live 竞争段替换了 canSubmit，不能证明真实任务准入。未实测跨机确认、进程重启或工作台断线。仅裁定 S1。

规格 1 项，最高 Major。规范 0 项，无新增阻断。
