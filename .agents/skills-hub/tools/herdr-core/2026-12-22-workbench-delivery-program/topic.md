# 2026-12-22-workbench-delivery-program

由 Lead 维护。承接 HUHU 工作台整批交付（Change A `2026-12-22-product-perfection-overhaul` 24 票 + Change B `2026-12-22-git-graph-and-vault-files` 15 票 + 总编排 `2026-12-22-workbench-delivery-program`）。

## 目标与验收

- 目标 — 在保持 100% 现有能力、零兼容直接替换旧实现、绝不损用户文件及不静默扩大外发授权的前提下，按 `program.md` 与 `spec.md` 完成全部 39 张原票实施、独立 Diff 审查、分波验收、全分支逐级合回 `main`、补丁升版（`v0.0.24`）、本地与 CI 终验、GitHub 正式发布、三 Change 联合复盘/知识沉淀/归档回推与资源回收。
- 验收 — 39 票同名报告与根 `evidence.md`、组合五场景、A01 vs 最终候选 E1–E3 性能对照、逐分支双亲合并与 `origin/main` 祖先证明、主线 CI / 标签 CI / Release 链接及 5 个制品摘要一致、归档提交推送回读与零本批遗留资源。
- 约束 — 严格使用 `.agents/skills-hub/dev/context/team/huhu-development-gpt.md` 全 GPT 团队（Codex `gpt-6.3-astra` Standard：实现/顾问 `xhigh`、多因/多约束顾问 `max`、独立 Diff 审查与调查协助 `high`）；worker 不再派发；worker 每次仅跑单文件定向单测、E2E 只写不跑；Lead 独占合并、构建、E2E、全仓检查与发布；全机硬上限 4 worktree / 7 存活会话 / 1 项验证或重负载。

## 共享位置与负责人

- Lead — 2026-12-23 按用户接续要求由 Pi 主会话接手原 Antigravity CLI 外部 Lead，12:05 由本次 Codex 主会话接任唯一 Lead；原会话只读，不恢复。已按本机 Core 地址、PID、工作树、两轮提交和回执核实交接，沿用同一共享根。worker 写终稿并在终端输出绝对路径，Lead 经 `hc wait` / `hc get` / `hc read` 核对。
- Core 连接 — 本机 Windows 默认 Herdr Core（`hc 0.1.23`，`\\.\pipe\herdr-core-cdewta-default`）
- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `D:\Document\code\huhu`（Change A/B/Program 在 `.agents/skills-hub/dev/changes/`；工作树在 `D:\Document\code\huhu\temp\skills-hub\worktree\`）
- 路径及身份核对 — 本机共享文件系统，Lead 与所有本机 Codex worker 使用相同绝对路径；Windows 上运行 pnpm 12.10.1 时前置 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin` 到 `PATH`（经 `node ...\pnpm\bin\pnpm.mjs` 避开 `@pnpm/exe` 卡死与版本切换 shim 报错，并可加 `--config.verify-deps-before-run=false` 加速 `exec`），重定向 `TEMP`/`TMP` 到 `D:\Document\code\huhu\temp\win-tmp` 保护 C 盘空间。单测务必经 `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- ...` 串行执行，严守全机单验证名额。

## 决定与交接

- **2026-12-23 暂停。** 用户因额度要求先合入已完成分支并推送。本批本机 worker 和 Core 终端已回收，无活动派发。t1hs 是启动超时、turn 0、未实际派发的简报，已回收，改由 t1ht 报告。t1gw/task08、09 仅为未派发草案，t1hk/task05 在调查阶段停止。原绝对工作树位置为当时记录。后续按[批次交接](../../../dev/changes/2026-12-22-workbench-delivery-program/handoff.md)接续，先核对实际提交、环境和当前指令。

- 14:20 Windows。A13 t1gx 已回执、审查、实跑交回并回收，保留干净 wt-slot-2 在 c698df8ca 等待同批合入。两条真实活跃连接跨第五页仍可交互。A12 t1gw/task06 仍在收口，t1hp/report05 与 report06 分别指出远端原回答和提前完成的核实缺口，排 task07–09。A05 未知写加锁事件五项已复现，t1hk/task04 修复。旧侧 a12-old-cal1 五阶段合计 592/592，后续同探针对照，尚无提速结论。正式版仍 v0.0.23，发布仅只读核实，主记录在 .agents/skills-hub/ops/runs/2026-12-23-huhu-workbench-release。

- 14:08 Windows。整合树 `5a7ee7071`。A05 t1hk/task04 持整合线产品和暂存区，交回后接图谱宿主 task05。w1-graph-r2 为 4/5，诊断 diag4 确认工作区提交按钮左侧命中调宽手柄，另有首次图谱自行退回。自动化 U07 3/3。A12 t1gw/task06 的 580de533b 与 a26caaf8a 按小提交逐一审，后续 task07 原目录恢复、task08 原远端确认。A13 t1gx/task06 的 eed244da0 已补验 ACC-WB-06，task07 补活动终端。旧侧 E2 将用同探针重采与 A12 对应项。接续看整合线 program.md、同名报告、最新 manifest 和共享槽。未升版未推送。

- 13:50 Windows。整合线变动与旧侧复核资料已存 `52c33ed7d`。旧侧 E3 实跑双端各 20 轮、每端六态。旧 Web Notes 的 D7 已逐字节核对窗后解析的 Worker，但未取网络体，保留失败。总索引在 baselines/calibrated/catalog-old-1348。A05 第四轮 `3c2a178c8` 87 单测与 12 条 E2E 通过，t1hd/report09 与 t1hr/report01 的组合新风险交 t1hk/task04，先由该执行者完成 t1hk/task03 的 W1 图谱和自动化首败核对。整合线暂存区仅 t1hk 操作。A12 第五轮 `f8ded41af` 收到两组复审。t1hr/task02 核对恢复时正文暂不可读，t1gw/task06 处理任务。A13 `0e0c38558` 由 t1hd/task10 复审，Lead 独立桌面复验。接续查整合线 program.md、原票、各报告与共享槽，仍未升级版本或公开。

- 13:24 Windows。A05 整合三修 ac3a40bbc 有 77 项单测与 10 条实跑，按 t1hd/report07 及 t1hn/report02 继续两条时序，整合线产品与暂存区仅 t1hk/task02 写入。A12 的 b393e917b 两组审查后 t1gw/task05 处理根身份和取消告警，t1hn/task03 诊断任务侧。A13 的 dc39c7592 交 t1hd/task08 独立审查。新一轮旧侧双端六态已实跑，E3 交互按每平台四批各五轮串行采集。t1hp/task02 核实 D5 专用 Worker 负时长边界。协作状态、原件及未验项以对应报告和整合线 program.md 为准。

- 13:06 Windows。主检出 `5f5fa7f6c` 保留旧产品，整合线资料到 `5f879b47e`（产品同 `a9b99ddd4`）。A05 已按 t1hh/report01 交 t1hk，持有整合线产品和暂存区，Lead 仅编辑未暂存 .agents 文档。A12 t1gw 已交部分小提交，t1hd/task06 固定只审至 44a8670fb，其余含任务图及回收修复须另审。A13 t1gx 在修。t1hj/report01 仅供 A14 开工前核对，尤须重对 A13 覆盖的入口。t1hh、t1hj、t1h1 已回收。
- A01 old07-editor 延迟诊断 20 键均有局部反馈，窗口及回执仍超时。t1hd/report05 接收失败样本，回读未确认，严禁重发。old08-package 时钟不连续，修正测量时钟后 old09-package 导入、旁路复算通过，取消不适用。桌面资产 D4 已实跑，Web Notes 的一个后台入口交 t1hm 诊断。本机 Windows 邮件适配器单个合成新项写入亦报 Windows 错误码 8，未处置用户凭据，10 条 IMAP 仍未通过。非必要轮询须分状态判断。D3 双端操作各 16/16，E3 无操作与未提交稿各 60 s 两端均已实跑，余下场景分批串行执行。

- 12:36 Windows。主检出保留旧版产品，私人会话索引仅本机保存。A01 的 E2 桌面读、受限读、调度、外改、导入和 SFTP 的样本及失败记录已在整合线报告补齐，交 t1hd/task03 独立审查。t1hf/report01 诊断两轮长文超时，t1h1/task05 仅写临时驱动，保留旧窗并拆分读请求与可编。A12 在 t1gw/task04，A13 经 t1gy/report07 和 t1hg/report01 确认三种丢稿路径，已交 t1gx/task04。t1hf 与 t1hg 均已回收。
- 整合线 a9b99ddd4 已构建，单 worker 独立桌面 w1-f123-e2e-01 11/11。t1hd/report02 关闭已知问题，另发现锁请求与离场、解锁和同代回补交错风险，t1hh/task01 仅诊断。A05 仍待修。W1 仍在验收，后续 A14 及以后各票、合回主线、正式发布和统一归档均未放行验收。

- 12:05 Windows，原 Core 与 6 名 worker 的地址、PID、模型及档位均已核对，另有 1 个 Huhu 主会话。主检出 a00bde66f，四树无在途合并。t1h1/task03 交回 57dc4d911、4dbcffb49、7c5ec87fc，t1gy/report05 接收，MCP 静态通过，A05 初设与读失败遗漏回原实施者，档案交原审查者。F1、F3 隔离测试不作交付凭证。整合树 react-aria 补丁包同版缺 5145 文件，Lead 独占恢复缺件和复核。t1h3 的脚本已交回，Lead 复采。

- 2026-12-23 11:50 Windows：保留原脚本及实跑记录。`t1gy/report04.md` 与 `t1gz/report05.md` 要求校准，E2 由 `t1h3/task02.md`，E1/E3 由新 xhigh `t1hc/task01.md` 独占各自临时脚本。`t1gz` 已验收回收，A12/A13 新提交依次交空闲独立 high 审查。双亲核对至 A11，产品尚未进入 main。所有试验和单测仍须串行，Lead 的 Win32 E2E、采样均按 `with-verify-slot.mjs` → `lead-run.py` → 独立桌面执行。

- 2026-12-23 11:32 Windows：`t1gz/report03.md` 与 `t1gy/report03.md` 补审两次整合后的修正。Lead 在整合线提交 `e4ea3132a` 和 `cfcd785d1`，已获 `t1gz/report04.md` 通过。E2 校准驱动由 `t1h1/report02.md` 交回，现由 Lead 在主检出实跑、`t1gy/task04.md` 只读审查。`t1h1/task03.md` 为整合线代码和 Git 暂存区唯一写入者，处理 F1–3，期间 Lead 只写整合线未暂存文档。A12、A13 在另两个检出，未移交前不交叉写入。

- 2026-12-23 接续：`t1gy`、`t1gz` 二轮审查回执均已接收，产品仍需返修。`t1h0`、`t1h1` 只读顾问交回后才重派 `t1gw/task03.md`、`t1gx/task03.md`。`t1h0` 已回收。`t1h2` 启动时 workspace routing discovery 超时，turn 0 已退出回收，保留未投递简报；A01 校准脚本由 `t1h1/task02.md` 接手 E2，`t1h3/task01.md` 负责 E1/E3。原样本不覆盖。主检出和整合树共享同一个验证名额。

- 2026-12-22 启动：用户发出完整 Goal 授权，确认采用 A 原型 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd` 与 B2 原型 `60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30`（均已用 `fingerprint.mjs --expect` 校验匹配），放行全部 39 票、全分支合回 `main`、补丁发版 `v0.0.24`、联合复盘/归档/个人化更新与推送。冲突一律以 A 为准。
- 启动基线提交：`main` 在 `f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5`（已提交启动时 4 份工作区规划与团队配置差异；产品源码与 `v0.0.23` / `81ed9dc1d` 零差异）。
- 已知环境提示：Windows 上向 Codex TUI 执行 `hc send` 后须立刻用 `hc get` / `hc read` 核对，若指令停在输入栏（`status=idle`），补发 `hc keys <id> enter` 触发执行。
