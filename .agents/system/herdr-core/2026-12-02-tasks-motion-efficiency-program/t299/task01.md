# Task: ef20 阶段一新增不变量 T2/T3 的可执行证明 · t299

- **终端**：`t299`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t299/report01.md`（完整临时稿后以不覆盖方式发布终稿）。共享根与连接见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/topic.md`。
- **工作目录**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`，HEAD `dd60c31b29e9d275a887703e76d57061d099ea6b` = 阶段一候选 4 = 效率 Change 正式基线）。另有四个 worker 在同一目录做 ef03–ef19，Lead 在 `.agents/dev/changes/` 写证据。**不要** git commit/stash/reset/checkout/clean，不改别人领域的文件。

## 背景
- 批次决定 B7（`/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b7`）：不变量登记表新增两项，由 ef20 出证据：
  - **T2**：同一 Vault 中 A→B 与 B→A 并发至多一个提交，任何时刻依赖图无环、无孤儿边（来源 tasks-nexttodo spec S3/S7）；
  - **T3**：一份执行输入在前置重开、`startAt` 未到或配置失效时不会首发；同一 `dispatchId` 至多投递一次（来源 tasks-nexttodo S5、ef T1）。
- 现有证明工具：`.agents/skills/dev-formal-verify-huhu-domains/`（`check.mjs` 已在新基线通过：647 项能力归属、9,792 次时间槽、65 条发生转移、520 次前缀差分、4 个故障变体被拒）。方法见 `.agents/skills/dev-formal-verify/SKILL.md`。
- 登记表：`/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/invariants.md`（本票你是 T2/T3 两行及其证明段落的唯一写者）；票据 `/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/tasks/20-proof-closure.md`，验收报告 `evidences/20-proof-closure.md`（Lead 写）。
- 实现位置：`plugins/tasks/src/engine/`（依赖、文件夹、批量、派发准入、回执）、`plugins/automations/src/engine/`（任务扫描、发生、受理）、`packages/vault`（操作日志/锁/事务）。相关测试在 `plugins/tasks/test/`、`plugins/automations/test/`。

## 要求
1. 对 T2、T3 各写出量词、故障模型（并发请求、进程崩溃于每个持久化步骤之后、重启、迟到/重复回执）、原子边界与代码映射（文件:行）。
2. 建立可执行检查：优先扩展 `check.mjs` 的同类有限状态搜索（或在该技能目录新增独立脚本并由 check.mjs 调用），对真实代码路径做映射：能直接驱动真实模块（例如用临时 Vault 调真实 service）就驱动真实代码；做不到的部分写明模型与代码的对应及未覆盖前提。
3. 对每条性质至少注入一个“破坏真实实现一处”的故障变体（例如去掉加边前的可达性复检、去掉 dispatchId 去重），证明检查会失败；撤回变体后复验通过。不要把变体留在代码里。
4. 运行：脚本与单测都必须加锁并单进程：`flock /home/wta/projects/huhu/temp/dev/verify.lock node <脚本>`、`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。Lead 的全量候选验收正持有锁约 2 小时，加锁命令会排队，这是预期的；先做分析和编写。**不运行** E2E、构建、打包、全仓类型检查、lint、knip。
5. 若发现真实缺陷：写出最小反例与复现，修复（只在 tasks/automations 相关文件内）并加回归单测；在报告中单列。

## 交付
- 检查脚本（及必要的单测）；更新 `invariants.md` 的 T2/T3 行与证明段落（保持现有表格与写法）。
- `report01.md`：性质定义、故障模型、代码映射、运行命令与输出计数、变体及其失败输出、未覆盖前提、发现的缺陷与修复。
完成后在终端输出一行 `DONE t299`。
