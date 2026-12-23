# t1gw · A12 任务操作实时状态与确认

Windows 原 GPT gpt-6.3-astra Standard xhigh，wt-slot-1 现有 feat/a12-restricted-search-and-read-models 分支从 task05 交回的干净提交接续。先 git status --short --branch、核身份、topic/manifest、根 AGENTS、A12、A07、dev-build、dev-debug、dev-tdd，客户端先做 zh-modern-web-guidance search/retrieve。任务侧已有顾问升级。完整核对 ../t1hp/report01、../t1hn/report03 与本会话 report04 并走查实际调用，逐项先用可达反例证明风险，无法复现给反证。只修已确认问题，不扩大范围。两个修正尝试同一问题仍存在就停该项交 Lead，其余独立项继续。禁止派发、切分支、合并、推送或写入其他检出。

1. S1 原生问题回答。受理、pending 重放与最后发送均核对实时任务状态，已完成不发。原身份、原问题、原回执，sending/unknown 只核实不重发。合成夹具，严禁真实外发。
2. S5 单项提前完成必须精确绑定当时用户确认的等待原因集合，含 ID，重开导致变化要再确认。复用批量原因契约，不留旧布尔兼容。全部能力描述、处理、CLI 与工作台调用、离场与撤销、测试和用户手册同批更新，禁止代用户确认新集合。不得影响常规完成和重开。
3. S6 受影响后续任务的同 ID 冲突不能漏清边或误改副本，核对实际字节、原 operationId、零步和部分步骤回执，未知不重发。S7 分类冲突回滚后待核实写失败，重开仍能从原记录继续操作，已确认操作不重做。必须保护用户文件与未保存输入。

独占写入仅限 plugins/tasks 的直接相关 engine、UI 和单测（排除 A13 的 TaskEditor.tsx），S1 所需 plugins/homecli 内部同步准入和直接测试、S5 所需 apps/cli/src/main.ts 与 cli.test.ts、直接相关的 contracts、手册 skills/huhu-guide/references/cli.md、实际能力清单与直接相关 E2E spec（仅写不跑）。不得改其他任务、保活与编辑器、全局授权或 S4、S8 的文件。范围不清先回告。按 S1、S5、S6/7 分小提交，核清单与 diff --check。按 task03 复测内存和磁盘、TEMP/TMP、共享 with-verify-slot.mjs 每次单文件 pnpm exec vitest run。禁止 E2E、截图、构建、全仓检查与性能采样。

主检出 temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r6 独立存放原件。唯一回执 D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report06.md，分组列 SHA、范围、首败及修复依据、实跑命令和各轮通过失败跳过未验、剩余边界和 Lead 验收清单，终端回告路径后停。