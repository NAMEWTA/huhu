# t1h2 · A01/E2 补采探针（只写测量脚本，禁止运行实验）

Windows，`D:/Document/code/huhu`，主检出 `main` 产品与 `f5f3dffdc` 一致（先核实，协调文档有并行改动，勿动）。核对 `../topic.md`、`../manifest.tsv`、自身地址、`git status --short --branch`。Codex gpt-6.3-astra Standard xhigh，已预留本会话，无验证/新 worktree 名额，RAM 34 GiB，C/D 可用 42/247 GiB，NTFS 无 inode。不得再派发。按根指令、dev-benchmark、涉前端先 zh-modern-web-guidance search/retrieve，读 `.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/tasks/01-perf-baselines-e1-e3.md`、12 原票、spec、breakthrough E2；见 `temp/skills-hub/worktree/wt-integration/` 同 Change A01 同名报告。仅可写主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e2/` 新探针及本任务回执。不改原脚本/结果、任何跟踪文件、代码、测试、配置、依赖，不提交。

Lead 核实原 `baselines/measure-e2.mjs` 仅微基准、task 单读 0/30、列表未验条数、编辑器未就绪、SFTP 为合成表格、变更与采样同线程。用现有 fixtures/真实应用入口写可复跑的补测，支持指定检出根、分阶段执行、输出新 JSON，主检出基线和 wt-integration 后续同一驱动，记录实际 git SHA、资源、计时边界、原始样本、失败/超时/跳过、分位、RSS，未达到成功条件不计成功、出错保留中间结果。不要引入依赖。优先如下：

1. `kernel/test/search-restricted-{fixture,perf.test,stages}.ts` 参考现成入口，真实 Dispatcher `vault.search` 五档可见度、纯库 scores/order/截断严格等价，区分冷建与热查、分类查询，保留正确授权、审计、拒绝。分开保留 A01 同条件 SearchIndex 10 次原序列逐查询比对。不要把两种口径混为一谈。
2. 正确 10k 笔记、2k 可查询任务文件、`notes.read`/任务单读/列表，先验数量、ID、内容后计时。独立进程产生 2k 外改，独立核实 watcher 真正全部追平，计事件循环延迟、超时；区分建库、读、同步。固定 64 MiB 大包可复用已有 compare-a10-import 或另给同条件方案，兼顾现有异步接口和实际回读。
3. 真工作台打开指定 50KB 长文，在编辑器键入并读回，真实 5k SFTP FileTable 首绘（可用现有隔离渲染夹具，无真实账号、禁止访问外部机器）。确无 Web 入口可写独立桌面受控脚本交 Lead。不能用自制 DOM 代替。仅使用临时库、测试凭据、回环地址，不写用户配置，不记录 token，不触发真实外发，退出只清本次 scratch。

仅脚本静态核对、`node --check`，不运行任何测试、浏览器、构建、开发服务器、基准、安装或重负载。按 topic 在 `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1h2/report01.md` 原子交回入口、参数与准确命令、输入/成功条件、限制与尚未验证项，回告绝对路径。Lead 负责独占验证与实跑。
