# A05 手动锁前读和锁事件 · t1hk

Windows 本机 gpt-6.3-astra Standard xhigh，先 git status --short --branch、核身份、topic、manifest、根 AGENTS、A05、dev-build、dev-debug、dev-tdd、客户端先 zh-modern-web-guidance search/retrieve。原整合线 ac3a40bbceaf9460ef6bcb64ecdb75700b3c4f12，沿用 task01 五文件及暂存区独占范围，本单即生效。Lead 只写未暂存 .agents 资料。只提交本人文件。禁改其他文件、切换分支、合并、推送、派发和重负载。

前轮 77 单测、10 项独立桌面 E2E 通过。读 ../t1hd/report07.md 和 ../t1hn/report02.md，顾问已复核两条相邻遗漏。用确定性反例分清主页无视图锁指令前读期间返回、无本地待决写时收到有效他端锁事件后迅速离开并重进。按现有订阅和会话边界做最小修复，清敏先于写，保留旧回执不补写、同代与不同代、实例变更、断线和未知响应条件，先红后绿。补判别性单测和两条 E2E，核对首帧与真实读写次数，勿删减已有验证或抬超时。同一故障两次修复尚未关闭则停下交 Lead。

实测 RAM 可用 34 GiB，C/D 42/247 GiB，NTFS 无 inode 指标。按 task01 复测并使用同一验证锁，逐个文件定向 pnpm exec vitest run。禁止 E2E、截图、构建、全仓验证。主检出 temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A05-r4 保留首败及实跑日志。核暂存清单和 diff --check 后提交。只写回执 D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1hk/report02.md，包含实际提交、复现和修复依据、验证数、未验边界、E2E 及风险，终端回告路径后停。