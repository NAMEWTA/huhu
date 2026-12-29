# 02 倒序日志扫描、三层仲裁与可靠投递

直接依赖为 [C1.01](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/01-herdr-client-protocol-and-snapshot-projection.md)。界面对应[走查记录](../prototype-review.md)中的 C1，确认后再实现可见变化。

输出经过授权的 history 读取接口（另带可核实的原生消息标识、发言来源和主体类型，无法归因标未知。派发、模式指令、worker 转述和内部 AI 输出不得当成人类消息），按 machineId、sessionId、provider 和游标返回来源、轮次、时间、时区、下一游标，供 C3.03 消费。只读已有可见记录，不扫其他项目。

扩展已有定向入口 `pnpm exec vitest run plugins/homecli/test/history-catalog.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-2可靠投递与屏幕弹窗应答submit--ensuresubmitted) · [spec.md](../spec.md#场景-360-mb-大日志倒序扫描与三层状态仲裁) · [spec.md](../spec.md#场景-5终端列宽泊车parkedholds与多机多仓-worktree)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `server-go/internal/herdrtranscript/linesback.go`、`electron/herdr/{core-status,submit,hold-park}.ts`、`shared/lib/herdr/prompt.ts`
交付：实现 2MB 尾向分块倒序 JSONL 扫描器（8192 缓存 + 防重写增量读）、三层状态真相仲裁器、`submit` + `ensureSubmitted` 可靠投递协议及 `ParkedHolds` 列宽泊车。
边界：独占写入 `plugins/homecli/src/engine/transcript/*`、`plugins/homecli/src/engine/delivery/*` 与对应单测；改造 `plugins/homecli/src/engine/history/scanner.ts` 复用 `LinesBack`。
当前代码指针：
- 已有：`plugins/homecli/src/engine/history/scanner.ts`、`plugins/homecli/src/engine/history/transcript.ts`、`plugins/homecli/src/engine/waiting.ts`、`plugins/homecli/src/engine/terminal-bridge.ts`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`plugins/homecli/src/engine/transcript/{lines-back,status-arbiter,prompt-parser}.ts`、`plugins/homecli/src/engine/delivery/{submit,hold-park}.ts`

## 实施要点
- `lines-back.ts`：用 `fs.promises.open` + `fileHandle.read` 从文件尾按 2 MiB 分块倒序切行，单行超 32 MiB 跳过不分配；增量读取 `linesSince(offset, fingerprint256)` 校验偏移前 256 字节防文件截断重写；结果缓存采用 8192 上限 LRU，半写文件缓存 `size` 而非永久 `null`（防 PM-325/PM-407）。
- `prompt-parser.ts` + `status-arbiter.ts`：识别 Claude/Codex/Pi/AGY 编号审批/提问/选择器/配额菜单，先屏蔽引用的他机屏幕文本（`blankHcNotes`）。保留根状态、驱动问题及辅助观察各自的来源。辅助观察可暂停投递，不写回 OSC，不生成授权动作。
- `submit.ts` 沿用 Core 的阻塞和草稿保护。仅对本次操作确定拥有的残留清理。按[场景 2](../spec.md#场景-2可靠投递与屏幕弹窗应答submit--ensuresubmitted)核对特殊输入与有限补敲，审批和结果未知一律不补。
- `hold-park.ts`：桌面视图关闭时泊车尺寸 hold（LRU 上限 32）；移动端软键盘 `typing=true` 临时借用并在收起时精准归还。

## 验收

- [ ] 对照[统一调用路径](../design.md#统一调用路径)，关闭标签时及时解除该视图的观察与写权，只泊车尺寸。保留同代未确认投递和草稿。关闭后迟到的帧不能写进另一终端，重开不得复用旧输入权或再次投递。
- [ ] 对 60 MB 模拟 JSONL（含 1 条 36 MB 巨型 Base64 行与文件末尾追加）执行 `LinesBack` 解析耗时 `< 50ms`，纯追加增量解析 `< 5ms`；文件被 truncate 重写后自动回退全尾扫。
- [ ] Transcript 报 done 但屏幕出现菜单时，保留根状态，标注疑似阻塞并暂停输入。引用他机文本不触发提醒。已有受控问题只保留一个可回答入口。
- [ ] 用户草稿和未知输入零清除、零补敲。验证 `/model` 特殊输入、有确证的滞留补敲、持续未提交保留原文。菜单变化、失联、换代与租约易主均不重发。
- [ ] `ParkedHolds` 在桌面关闭 90 列视图后维持 90 列不回弹 200 列，第 33 个泊车按 LRU 淘汰最老项，移动键盘借用结束精准复原原列宽。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/homecli/test/lines-back.test.ts`、`plugins/homecli/test/status-arbiter.test.ts`、`plugins/homecli/test/reliable-submit.test.ts`、`plugins/homecli/test/hold-park.test.ts`。

扩展 `plugins/homecli/test/{native-answer-admission,terminal-bridge,history-evidence-window}.test.ts`。检查只读连接无输入和尺寸写入，旧问题与自动转述不会成为可操作提示或 C3 用户事实。
