# t1gx · A13 第三轮修复

本机 Windows，复用 `gpt-6.3-astra` Standard xhigh，唯一写入者。先核对 `../topic.md`、`../manifest.tsv`、自身身份及 `git status --short --branch`。工作树 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-2`，`feat/a13-ws-subscribe-first-and-keepalive`，从 `1ab421c1d9ec03f1ce7db59dbc18aae116aeda23` 追加提交。原票 `.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/tasks/13-ws-subscribe-first-and-safe-keepalive.md`，A 已确认原型 32a9bf4d。沿用 task01、02 产品约束与两轮证据。完整阅读 `../t1gz/report02.md` 与 `../t1h1/report01.md`（381 行，按段读完），已完成只读升级。对照代码选择能证明安全的最小方案，不逐句照抄建议。

授权顾问报告 25–32 行表列 33 个路径（含 P06 独占、browser-drafts、两种 DirtyDoc 生产者、必要的 dashboard intent 发现标志），另允许本票 HabitsCard、直接受影响的同目录 workbench 单测及 `tests/e2e/workflows/keepalive-lru-settle.spec.ts`。A12 全部文件禁写；不改会话 Cookie 协议、shell.spec、工作台视觉、票据文档。必要扩围先交回。

- B5：旧会话早失效也要同步隔离、完整捕获最后输入，确认前不误删，确认后仅处置原草稿一次，不误伤后写/新登录。测试 WS/HTTP 401 与 204 先后、失败重试、重复通知。不得引入跨标签页误删除，明确协议外限制。
- B2：无业务日证明的日期相关读必须定向补齐，同水印且有充分覆盖证据的其他查询不冗余重拉。M1/M2：看板重置不丢习惯输入；真实过期 resync 立即清敏，但同端点身份库未结布局、原意图/操作号须保留、能回读，换身份撤权绝不串。未知写入只按原键核实。
- M3：锁定确认的内容代次，含文档桥接、队列、退场、迟到编辑与任务编辑器。不可顺带提交新改动、重复成功动作或误离开。M5：HUHU_P06=1 实跑三例，保留内部事件 ID，出站按局部水印验证。M8：保留原 E2E，分开可操作与停用/拒绝/异常状态。N4：扩展项按当前可见性过滤，排除结果路径。禁止放松断言。

根 AGENTS、dev-build/dev-tdd、前端先执行 zh-modern-web-guidance search/retrieve。预留本会话、本工作树，A12 并行，RAM 33GiB，C/D 可用 42/247GiB，NTFS 无 inode。每次单测复查资源，按 topic 重定向 TEMP/TMP，必须经主检出同一 `with-verify-slot.mjs` 串行 `pnpm exec vitest run <单文件>`（顾问第9节）。禁止再派发、全套、全仓检查、性能、构建、E2E 或截图。受影响文件 oxfmt，核对暂存和 diff --check 后提交，不切分支、不合并、不推送。

在主检出同目录 `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gx/report03.md` 原子交回，列首败、依据、文件、提交、命令与通过/失败/跳过/未运行、E2E 清单与剩余风险；日志放主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A13-r3/`。回告绝对路径。
