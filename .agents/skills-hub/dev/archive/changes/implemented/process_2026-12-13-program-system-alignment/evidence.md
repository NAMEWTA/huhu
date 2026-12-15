# Huhu 0.0.5 · Windows 联合验收

2026-12-15 后续补丁 [v0.0.6](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.6) 交付 P7 尺寸和 Wiki 目录修复。[五项复盘与验收边界](retrospective.md) · [发行闭环](evidences/04-acceptance.md#v006-正式发布)。下方保留原版结论。

[验收明细和合入证明](evidences/04-acceptance.md) · [批次记录](program.md) · [原始目标](goal.md)

**已发布 [HUHU v0.0.5](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.5)**　实测产品与发行标签为 `552bd37220dbbd373c02cf208209bc0f4d5f19fb`。2026-12-15 在 Windows 11 x64 完成本机可执行范围。首轮 7ea92b923 后修复 Wiki 新页面被外删时目录链接残留的问题，按影响复验。38 份成员报告和 4 份组合报告均已登记。仅有主检出和 main 分支。发行后仅调整常规 CI、测试与验收资料，最终同步点以 main 回读为准。见 [04 发行复验](evidences/04-acceptance.md#发行复验)。

- [知识与撤权](evidences/01-knowledge.md)覆盖跨端更正、联查、显式引用、撤权、遗忘及双门槛整理。[Wiki S8](../feature_2026-12-12-markdown-wiki-memory/evidence.md)另记 Windows 成品中向量资源清零。重复词法查询在 320 文档同机样本中位 17.20 → 3.62 ms，冷查 15.88 → 16.50 ms。
- [工作台](evidences/02-workbench.md)与[完整入口](../feature_2026-12-12-workbench-ui-ux/evidence.md)核实 276 个确认入口、档案子目录、任务重试和焦点。60 Hz 主组与补充组共 11 项、1,840 次。Web 1280 最高含边界慢帧 0.227%，H5 390 为 0.279%。H5 使用触屏仿真。
- [终端、SSH 与 Git](evidences/03-sessions.md)覆盖原会话、分栏、草稿、回接及实际包内本次密码连接。系统凭据写入受阻，持久化路径未通过。测试保护副本与原生结果分列。见 [七项遗留验证](../process_2026-12-13-seven-integrated-verification/evidence.md)。
- [性能](../refactor_2026-12-08-whole-system-performance/evidence.md)记录 4,000 边星形图构造 4.85 → 0.15 ms、平铺目录同一页中位 501.233 → 61.107 ms。混合校准 9 次均迟到，未得到容量 G，没有整机加速结论。

**交付边界**　原件在 `temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/`。[Windows x64 发布包](https://github.com/NAMEWTA/huhu/releases/download/v0.0.5/HUHU-0.0.5-win32-x64.exe) 未签名。本机另行构建的安装包在 `D:/huhu-win-1214-1bcfae9/release-552bd3722/HUHU-0.0.5-win32-x64.exe`。哈希和复验见 [W02](../feature_2026-12-12-markdown-wiki-memory/evidences/02-distribution.md)。全量中断、条件跳过、复验、缺设备及未运行项见 [04](evidences/04-acceptance.md)。[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/49464584583) 已通过，五个制品均与校验清单相符。异平台结果只计入 CI。
