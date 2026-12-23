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

- 12:36 Windows。主检出保留旧版产品，私人会话索引仅本机保存。A01 的 E2 桌面读、受限读、调度、外改、导入和 SFTP 的样本及失败记录已在整合线报告补齐，交 t1hd/task03 独立审查。t1hf/report01 诊断两轮长文超时，t1h1/task05 仅写临时驱动，保留旧窗并拆分读请求与可编。A12 在 t1gw/task04，A13 经 t1gy/report07 和 t1hg/report01 确认三种丢稿路径，已交 t1gx/task04。t1hf 与 t1hg 均已回收。
- 整合线 a9b99ddd4 已构建，单 worker 独立桌面 w1-f123-e2e-01 11/11。t1hd/report02 关闭已知问题，另发现锁请求与离场、解锁和同代回补交错风险，t1hh/task01 仅诊断。A05 仍待修。W1 仍在验收，后续 A14 及以后各票、合回主线、正式发布和统一归档均未放行验收。

- 12:05 Windows，原 Core 与 6 名 worker 的地址、PID、模型及档位均已核对，另有 1 个 Huhu 主会话。主检出 a00bde66f，四树无在途合并。t1h1/task03 交回 57dc4d911、4dbcffb49、7c5ec87fc，t1gy/report05 接收，MCP 静态通过，A05 初设与读失败遗漏回原实施者，档案交原审查者。F1、F3 隔离测试不作交付凭证。整合树 react-aria 补丁包同版缺 5145 文件，Lead 独占恢复缺件和复核。t1h3 的脚本已交回，Lead 复采。

- 2026-12-23 11:50 Windows：保留原脚本及实跑记录。`t1gy/report04.md` 与 `t1gz/report05.md` 要求校准，E2 由 `t1h3/task02.md`，E1/E3 由新 xhigh `t1hc/task01.md` 独占各自临时脚本。`t1gz` 已验收回收，A12/A13 新提交依次交空闲独立 high 审查。双亲核对至 A11，产品尚未进入 main。所有试验和单测仍须串行，Lead 的 Win32 E2E、采样均按 `with-verify-slot.mjs` → `lead-run.py` → 独立桌面执行。

- 2026-12-23 11:32 Windows：`t1gz/report03.md` 与 `t1gy/report03.md` 补审两次整合后的修正。Lead 在整合线提交 `e4ea3132a` 和 `cfcd785d1`，已获 `t1gz/report04.md` 通过。E2 校准驱动由 `t1h1/report02.md` 交回，现由 Lead 在主检出实跑、`t1gy/task04.md` 只读审查。`t1h1/task03.md` 为整合线代码和 Git 暂存区唯一写入者，处理 F1–3，期间 Lead 只写整合线未暂存文档。A12、A13 在另两个检出，未移交前不交叉写入。

- 2026-12-23 接续：`t1gy`、`t1gz` 二轮审查回执均已接收，产品仍需返修。`t1h0`、`t1h1` 只读顾问交回后才重派 `t1gw/task03.md`、`t1gx/task03.md`。`t1h0` 已回收。`t1h2` 启动时 workspace routing discovery 超时，turn 0 已退出回收，保留未投递简报；A01 校准脚本由 `t1h1/task02.md` 接手 E2，`t1h3/task01.md` 负责 E1/E3。原样本不覆盖。主检出和整合树共享同一个验证名额。

- 2026-12-22 启动：用户发出完整 Goal 授权，确认采用 A 原型 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd` 与 B2 原型 `60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30`（均已用 `fingerprint.mjs --expect` 校验匹配），放行全部 39 票、全分支合回 `main`、补丁发版 `v0.0.24`、联合复盘/归档/个人化更新与推送。冲突一律以 A 为准。
- 启动基线提交：`main` 在 `f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5`（已提交启动时 4 份工作区规划与团队配置差异；产品源码与 `v0.0.23` / `81ed9dc1d` 零差异）。
- 已知环境提示：Windows 上向 Codex TUI 执行 `hc send` 后须立刻用 `hc get` / `hc read` 核对，若指令停在输入栏（`status=idle`），补发 `hc keys <id> enter` 触发执行。
