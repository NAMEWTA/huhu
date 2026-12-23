# 01 采集冷启动、大库热操作与交互空闲性能基线（E1–E3）

规格：[spec.md](../spec.md) 第三节统一 SLO（M1/M2/M3）与 [breakthrough.md](../breakthrough.md) 第二、五节实验 E1–E3；本票不改动任何产品行为，只交付基线测量脚本/探针运行结果与可复查原始基线数据，作为全仓所有性能优化票据的双侧对照锚点。
共享上下文：[plan.md](../plan.md) 共享上下文与 [environment.md](../../../context/environment.md)（单项重负载串行、启动前 RAM ≥ 20 GiB 与卷 ≥ 40 GiB）。
交付：在隔离测试资料库（L1: 200 笔记 / L2: 2,001 笔记 / L3: 10,000 笔记）上实际测得基线提交（`v0.0.23` / `81ed9dc1d`）的 E1 冷启动分阶段毫秒、E2 大库受限检索（0/1/10/50/100% 可见度）与热操作/大包导入指标、E3 单次首次反馈与整轮 INP 及 6 态后台空闲采样，并保存基线数据供后续切片对比。
直接依赖：无（待用户最终放行本 Change 后即可作为首个无阻塞切片开工）。
边界：仅允许在 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/` 输出原始采样与在 Change 证据目录沉淀摘要；**严禁修改任何产品源码、测试或依赖**。单机重负载独占 1 个验证名额。
当前代码指针：复用仓库已有基准与探针脚本（如 `scripts/` 下现有基准入口与 `apps/desktop/out/renderer/`、`apps/web/dist/` 构建测量入口，实施前按 `git ls-files -- scripts/` 复核）；若需补最小只读测量脚本，暂置于临时目录或经 Lead 审定后单列。

## 实施要点
- 严格区分并分别记录 E1 六个起止点：空白配置首启、独立冷进程自动恢复、热重连、索引可搜、可输入并保存回读、后台同步完成。
- E2 必须覆盖 0/1/10/50/100% 五档可见度下的受限 `vault.search`、`notes.read`、`tasks.read`、长文键入、5,000 行 SFTP 列表首屏、2,000 文件外部变更事件循环阻塞、固定大包导入成功/失败数与峰值 RSS。
- E3 分别在无工作、脏稿、活动终端、OAuth 登录中、计划到期、断连重连 6 态下采样 60s 轮询与唤醒，并单列单次首次反馈时差与每轮 INP p95。
- 每次采样附精确提交 SHA、平台、电源/空闲状态、样本规模、成功/失败/超时数与分位算法（遵循 `AGENTS.md`）。

## 验收
- [ ] 在隔离测试库实跑 E1（L1/L2/L3），产出包含全部 6 个起止点、Desktop/Web 入口实取字节与字体字节、总 RSS（含共享内存口径）的可复查基线数据；证据存于 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/e1-cold-start.json` 并在票据报告汇总。
- [ ] 在 L3 隔离测试库实跑 E2，产出 0/1/10/50/100% 五档受限搜索延迟、单读、输入、5k SFTP、2k 变更阻塞与固定大包导入结果及峰值 RSS；证据存于 `baselines/e2-hot-ops.json`。
- [x] 在桌面与 Web 分别实跑 E3，产出菜单派发、Rail 展开、切页、弹窗开合的单次首次反馈与整轮 INP p95 及 6 态 60s 空闲采样；证据存于 `baselines/e3-interaction-idle.json`。
- [x] `git status --short` 确认零产品源码修改，采样期间未触发内存/磁盘红线。

> 验收报告：[evidences/01-perf-baselines-e1-e3.md](../evidences/01-perf-baselines-e1-e3.md)（基线 `f5f3dffdc` / `v0.0.23`，2026-12-23 已校准双端六态及每端 20 轮交互，见报告的 catalog-old-1336。E1 专用 Worker 和 E2 长文未取得完整证据，保留原件）。

## 验证入口
- 由 Lead 在满足 RAM ≥ 20 GiB、磁盘 ≥ 40 GiB 条件下独占 1 个验证名额串行执行；Windows 涉及有界面窗口时走隔离桌面或交 Linux/CI 实跑并注明平台。
