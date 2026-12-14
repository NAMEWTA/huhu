# 09 交付包组成与重复资源的验收记录

**有证据保留**。正式阶段一基线 `d9b3eb9a` 的真实 ASAR 中，有 280 个同相对路径、同 SHA-256 的双端文件，占第二份原始空间 11,823,744 字节。两端各自解析本地根，直接删一份会使对应入口的 PDF、表情或关系图资源缺失。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/09-distribution.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

- Renderer 505 个文件、46,684,589 字节，Web 505 个文件、32,036,752 字节。ELK worker 为 1,631,868 字节，PDF cmaps、字体和 WASM 合计 3,510,867 字节，`api` 表情数据为 1,575,955 字节。[桌面协议](../../../../../../../../apps/desktop/src/main/index.ts#L322) · [Web 静态路由](../../../../../../../../packages/kernel/src/server/web-assets.ts#L18) · [关系图 worker](../../../../../../../../plugins/tasks/src/ui/graph-layout.ts#L5)
- 正式基线 Linux ASAR 为 728,710,961 字节，旁置解包项 52,356,033 字节。AppImage 334,749,404 字节，deb 256,752,996 字节。历史同配置空窗口 AppImage 125,178,800 字节、deb 99,743,900 字节，约为这两个基线制品 1% 预算的 37.4 和 38.8 倍。[空壳探针](../bench/electron-shell.mjs) · [空壳散列](../bench/measured-samples.json)
- AppImage SHA-256 为 `65afa81916e71f9e42328f12a6cca2a2e4378826f911f3d314be9fae00c1759e`，deb 为 `36f90bca2400c228aa9355dbb3a99ba86bc78dafa802c34fcddffdb96a8e8d60`。原件位于 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t297/` 的 `distribution.log` 与 `distribution-out-new.log`。
- 本票只读统计，无生产改动与定向单测。Windows NSIS、macOS DMG、安装后核实、各端离线资源和压缩 A/B 待 Lead。取得保留两端响应字节、MIME、安全边界与离线的共享路径后，再以成品验证去重收益。

## Lead 阶段二候选复测（2026-12-04）

本票没有保留产品改动。候选两种 Linux 包与阶段一相差不到 0.001%（AppImage 334,733,890 B，deb 256,817,164 B）。[21 结算](21-integration.md)
