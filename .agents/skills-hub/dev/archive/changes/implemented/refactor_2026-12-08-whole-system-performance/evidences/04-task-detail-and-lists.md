# 04 · 任务详情与长列表

## Windows 长列表与详情

b846a126e 构建，eded7bca8 测试，tasks/04-task-detail-and-lists/win-tasks-b846a12。pnpm e2e tests/e2e/workflows/tasks-long-list.spec.ts --workers=1 --retries=0，1/1，千条任务三种密度滚动、顺序键盘和批选通过。列表渲染行为不计为服务端提速。[焦点复测](../../process_2026-12-13-seven-integrated-verification/evidences/01-web.md)仅浅色任务阶段完整，其他对照仍待测。

## F11 真实对账与首次响应

Windows 2026-12-15，联合目录 integration/windows-1214/freeze-92ea5b2a9 下 20-f11 初次准备超过 180 秒。保留原件，只在未启动引擎的测试准备期替换独占新建文件的写入，测量时恢复原写入。20-f11-r2/activity.json 记录 Node 24.21.0，每档 2 条活跃记录与 5 次检查，三组均正确，单测 133.634 秒。已结束派发 0 / 1,000 / 10,000 条时，检查中位 0.186 / 0.033 / 0.054 ms，响应中位 7.94 / 6.62 / 2.18 ms，读次数中位全为 0。首轮仍读取 10 / 7,010 / 70,010 次，响应 P95 74.3 / 7,859.7 / 45,102.3 ms，峰值采样 RSS 最多 767,217,664 字节。热路径不随历史条数重复扫描，首次读取仍受历史量影响。小样本含冷启，不能用于推断吞吐提升。
