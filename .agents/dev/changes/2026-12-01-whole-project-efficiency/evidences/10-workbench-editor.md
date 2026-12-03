# 10 首页、Web 与编辑器首次交互的验收记录

有证据保留。真实 Engine 测到两张首页卡片各发出一次 `notes.list` 并各读取 4 篇笔记，两张卡片有独立准入、失败和卡内重试。点击预读与文档会话也分别观察当时的授权和文件状态。保留当前首页读、模块加载和编辑器停放。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/10-workbench-editor.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

阶段一 `d9b3eb9a` 的 Lead 运行中，2k 库到桌面首页 2,511 ms，200 轮笔记与预览开关通过。第 100 与 200 轮的监听器和节点数均为 655 与 2,094，存活 Worker、Blob URL 和观察者均为 0。1 MiB 打开为 509 ms，5,000 行输入的 P95 为 35.4 ms，两项超过用例阈值。分阶段探针无内部样本，尚无法定位成本。首页「近期笔记定位、失效和撤权」及「概览失败，其他卡片可用」用例均在基线通过。保留停放与独立错误处理。受控采样复现超预算结果或找到真正关闭后仍残留的文档或订阅时，再沿观测到的阶段优化。[基线耗时摘录](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t295/stage1-candidate5-perf.txt) · [200 轮原件](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t295/stage1-candidate5-leak.json)

定向命令 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts`，2/2 通过。用加锁的 `node probe.mjs home` 走真实桌面主体 HTTP 入口，2k 与 10k 各 12 组并发双请求。双请求完成中位分别为 80.022 ms（59.029–118.431）和 109.750 ms（81.721–150.037）。响应合计分别为 2,280 B 和 2,266 B，两个摘要的四篇笔记逐项一致。用例表明共享结果会跨越独立授权和失败边界，因此保留方案，没有候选 B。该票只更新本记录。受邀 Web 与桌面的同候选冷／暖 profile、离线行为和连续帧对照待 Lead。[Engine 探针原件](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t295/home-a.out)

### 前期证据

已移除 Notes 文件树旧偏好读取和隐式迁移，当前格式和默认空规则有 P8 分析与实际回归。首帧分包、首次激活、IME 和全编辑器长会话的优化仍待验证。

`pnpm exec vitest run plugins/notes/test/service.test.ts` 共 48/48 通过，包含当前偏好文件、内部移动及外部改名。最终候选在 `tests/e2e/knowledge/journey.spec.ts` 定向运行“隐藏后原标签、双链和搜索仍可访问，重启后从管理恢复”通过。实际写入的 Markdown、偏好 JSON、目录外部改名及重启后的恢复均有断言。与收件转换一起串行执行，2/2 通过。

## Lead 阶段二候选复测（2026-12-04）

本票没有保留产品改动。首页与编辑器相关的 Playwright 用例在候选全部通过，D12 视觉与动效重放与阶段一一致。[21 结算](21-integration.md)
