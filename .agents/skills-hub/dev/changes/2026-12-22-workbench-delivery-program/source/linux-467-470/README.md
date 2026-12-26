# Linux 开发验收 #467–470

以下是四次独立的候选校验。不同源码、不同范围的通过数不能相加为 39 票的最终结果。原件均比对 GitHub Actions 公布的 SHA-256、字节数及 ZIP CRC。只存结构化证据和 #469 的一张真实合成夹具截图，不存用户资料或构建日志。

## [#467](https://github.com/NAMEWTA/huhu/actions/runs/51711007840) · failure

A22 修订前相同 UI 全文件 26/28，两条原断言失败；修订后 UI 28/28、图 4/4、历史 15/15、执行域 5/5，均无跳过或未处理异常。Sync 计数 24/24 且 0 skip/todo，但严格逐名清单只收到 23 项，不能随意赋给第 24 项。工作流失败，不能签 A22 或整批。

产品 `15c584dceece763109c13e298bba23f863638b4a`；QA `caaf9b19d4a8c8eb9e764447a2d43301b8182ef4`。 [GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51711007840/artifacts/17818717703) · [校验一致的 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-467-470/467.zip) · 52711 B，SHA-256 `e349c9e7b6ee45bb6b80117b3c2675c45f0f66865d4354b483b4c910130bc66f`。

## [#468](https://github.com/NAMEWTA/huhu/actions/runs/51711174841) · success

A12 有界 watcher 恢复：原版健康状态 0/1，中间版状态 1/1、单文件恢复仍 0/1；新源码六套为 1/1、1/1、16/16、50/50、1/1、2/2（71/71），均零跳过和未处理异常，17 个阶段完成。只验证功能；没有重新测 10k 查询、2,000 事件或 <50ms 的最大阻塞。

产品 `2a2c6b0857b6f9e8e58fbed681f8a7059e0ec797`；QA `31017f7e106a5ba0b8f866d59d0d41233446a56b`。 [GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51711174841/artifacts/17818628319) · [校验一致的 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-467-470/468.zip) · 58760 B，SHA-256 `edbb5cd74b8815d15e4813a09f6c3d0385395f30ac317b59e706f9e5202ab62b`。

## [#469](https://github.com/NAMEWTA/huhu/actions/runs/51711200607) · failure

B13 核对的是已批准 B2 原型组合指纹与实际产品，而非把指纹当 commit。两个单测文件分别 23/23、4/4，构建及 Chromium 准备成功。Web 首个真实鼠标手势的 pointer capture 断言在 407 行未通过；Desktop ClockField/DST 有真实超时，但旧回执未留首个卡住步骤。六张要求图仅有一张 Web 早晨 07:15 PNG（320×276）；目检大读数为 7:15，而原型为 07:15。不能把这张图当作输入命中、四时段、桌面或 DST 通过，也不替产品猜测根因。

产品 `98e0a3158e65f99ecf52fd610fb9df3bf1dc6647`；QA `df8bde98214bbc993b0cc2c2577ad3da1c6ee637`。 [GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51711200607/artifacts/17819194289) · [校验一致的 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-467-470/469.zip) · 139913 B，SHA-256 `7d857931debf7889261740514e56c200882e35039c89705f488c7c451a8e99a6`。

## [#470](https://github.com/NAMEWTA/huhu/actions/runs/51711981860) · failure

A14 全库 lint 和 67 文件格式、347/347 定向、2/2 产物、桌面四个系统页往返 1/1 通过。desktop / dual-web / standalone-web 的必要结构 CSS 为 174,478 / 175,923 / 175,908 B，相比 #459 各少 12,650 B，仍高于 120,000；JS gzip-9 为 362,860 / 361,991 / 353,030 B。两种 typecheck 都报告同一处 TS2339（packages/ui/test/author-button.type-tests.tsx:79:6）。真正的无库、登录、恢复 Home、直达 Notes、Notes 返回 Home 五次观测均没有合格数据：第一条即在 renderer-entry-receipt.ts:91:84 抛错。缺失不能算 0 B；图也不能替代这些入口，尤其不能从 Notes 排除必要编辑样式。整体失败。

产品 `25028f992134c1ee4b70204bdbebb215fde29556`；QA `a65792581642cfbd4c32aaad415beb437d0b12eb`。 [GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51711981860/artifacts/17818993402) · [校验一致的 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-467-470/470.zip) · 93701 B，SHA-256 `b9d8707067ff339f3fb0109d366b274947cbbf648da93463ef1dd0749339361c`。
