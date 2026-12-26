# Linux #450：A12 量尺复验被监督回执中断

**结论：运行失败。原错误未证实，两个产品候选未运行，未测任何 10k 性能。** [真实 Linux 运行 #450](https://github.com/NAMEWTA/huhu/actions/runs/51706310686/job/159839436569)，[CI 提交 a463c3fc9](https://github.com/NAMEWTA/huhu/commit/a463c3fc90eccc5fcb0643ff0c49ea447d1b8816)；另两个普通作业跳过。[原 summary](summary.json) 保留了每项状态与固定输入、独立 worktree、软件版本、有效锁文件摘要。

- 原分支 c9ffe5f1b → 仅加反例的 6c8c6769e → 量尺修复 7b9f59ce3 → 产品优化 de2478550 → 本次五文件 CI 包装。使用同一标准 Ubuntu 22.04、实际 Node 24.24.0 / SQLite 3.54.1 / pnpm 12.10.1 / Vitest 3.2.7。
- 建立专属 worktree、pnpm 版本与存储核对、冻结安装、Vitest 版本和切换至旧源六步通过。`old-stages` 的进程退出 1，但独立监督回执不存在，收据解析报 `ENOENT`；只有运行前单样本 14.05 GiB，不能声称该阶段有完整资源记录。预期的 rank count 0 对 1 原反例**未认证**。两个候选阶段及其余功能套件未运行。
- 已查实是验证工具本身的文件归属错误：[`workbench-owned-command.py` 在 a463 版本](https://github.com/NAMEWTA/huhu/blob/a463c3fc90eccc5fcb0643ff0c49ea447d1b8816/.github/scripts/workbench-owned-command.py) 第 17 行把监督器目标赋给 `receipt`，第 167 行对 Vitest 命令又把同名变量指向 Vitest 自己的回执。同一个闭包在 32/37 行收尾时误写后者，真正的监督器文件未产生；父进程于 338–340 行先读该文件即失败。即便确有原生断言失败，本回执不能证明是哪一条。
- 修正将监督器、Vitest 和结构 JSON 目标严格分开，保留三项真实运行时错误检查；监督器按独占临时文件与拒绝覆盖的原子链接发布，既有文件不会被取代。分别对旧/新代码中**实际的函数和闭包绑定**用合成文件演示了三例：旧版覆盖次级收据且无监督器文件、新版两份并存、新版拒绝覆盖既有监督凭证。该演示不等于 Linux native 或 Vitest 复验。
- 后续先在同原产品提交上用修复的监督器验证明确的旧首败及 A/B 功能结果，行为/安全均通过后才跑独立 10k 对照。单对仅诊断，五组完整配对、每浓度目标、实际外部变更到完整回读乃至 A24 仍须分别签收。

[官方原件 17816009377](https://github.com/NAMEWTA/huhu/actions/runs/51706310686/artifacts/17816009377)，20,406 B，SHA-256 `f5d9e04c3f18f73beafbbd258667b77f5cfafcde625d6f279f9f0e188c7e1652`，ZIP 完整性已核对；本文未公开内部原始日志、路径、用户/主体数据。
