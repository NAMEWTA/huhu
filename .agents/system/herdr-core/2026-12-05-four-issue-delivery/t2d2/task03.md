# #25 04 在只读 Vault 的临时运行目录回退时发现已有外部包

Lead t2cw，worker t2d2，工作目录 /home/wta/projects/huhu。Lead 接收了 task02 的代码及 3 项图片测试，接管其余浏览器、类型、vendor 和桌面验证。现在只负责 #25 04 的原票第 5 项中已经定案的只读发现与数据保全。无需 K2 矩阵或插件中心界面决定。

在 ed715901，Lead 用真实 Engine 安装随仓 quick-clip，关闭后将本任务临时 Vault 的 .huhu 设为 0555，以 readOnly 重开。Vault 依约使用 scratch 运行目录，已有包却从 plugins.list 消失。零运行、原安装记录和本机信任等四份字节未变，失败观察与脚本见 temp/dev/2026-12-05-program-issues-21-24-25/runs/external-readonly-discovery-before.log、external-readonly-discovery.mjs。

请用已有 Vault、ExternalPlugins 原始安装目录、信任记录和断写机制修复这条正常产品路径。读原 Vault 中已有的安装记录、授权、包及清单，让只读管理列表可见而外部 Host 数仍为零，拒绝现有安装/授权/启停等写并保全包、数据及授权。验证 scratch 内不写临时安装/信任/偏好。仔细区分运行文件与原件，核对实际构造调用及自定义 stateDir 的语义；保持普通可写 Vault 及不需要 scratch 的只读 Vault 行为。K2 和启动/最终诊断 DTO 的其余所有者与依赖仍依原计划，请勿假造最后的 runtimeState。独占 packages/kernel/src/plugins/external.ts 及 apps/engine/test/external-plugins.test.ts。如真实依赖需改其他文件，先回告原因，boot.ts 留作既定交接。

按项目约定先做定向红绿验证，每次仅通过原 runs/unit-one 运行一个 Vitest 文件。不要派发、提交、操作真实用户 Vault、运行全仓/构建或 E2E。完成在本目录写 report03.md 后经 hc 交付完整路径。
