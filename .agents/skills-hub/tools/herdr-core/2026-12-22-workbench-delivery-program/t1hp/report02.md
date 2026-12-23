# t1hp · A01 旧侧资产诊断复核

**桌面 D4 两条可保留。Web Notes D4、D5 仍各失败一次。** 支持下一轮在定窗后只读原 Worker 的源码，但须把结论限定为「窗内请求完成，事后在原专用 Worker 找到与构建逐字节一致的已解析脚本」。仅靠 `Debugger.enable`、`scriptParsed`、`getScriptSource` 和存活检查，不能签认「窗内已执行」。若指标要求执行，仍缺独立的执行证据。不能回填旧轮。

## 范围与依据

2026-12-23 Windows，先查 `git status --short --branch`，主检出 main 领先 1，已有编排改动。终端 t1hp 与 manifest 的 task02 active 一致。已核对 topic、根 AGENTS、dev-review，按 zh-modern-web-guidance 在本地只读执行 `search "measure resource timing"`、`retrieve performance`。依据 A01 原票、`spec.md:39–48`、`breakthrough.md:71–74,80–82` 的 M1/M3 和 [t1hm 回执](../t1hm/report01.md)。仅审主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e13-assets-d{4,5}/` 下脚本及三份 `results/diagnostic/*/result.json`。下表按目录 UTC 时间定位。

三份均为单次诊断，交流电、忙碌、设备申报 100 Hz，无库 0 篇，L1 200 篇。原件均记载 `5f5fa7f6cecb15609a3e9a7599255bdebe990d69`、stable，桌面产物摘要前缀 `58d0cbf20170`，两份 Web 均为 `f03737336840`，D4/D5 驱动分别为 `5f071edf9ba9`、`5f9a6149ebdd`。按 common.mjs:107–123，v0.0.23 / `f5f3dffdc` 来自桌面构建记录。与原票 `81ed9dc1d` 的产品等价性沿用 t1hm 说明，本单未核构建或 Git 差异，Web 构建提交无法由桌面记录推出。

## 规格轴 · 已有证据

| 目录时间及宿主 | 成功 / 失败 / 超时 | 可确认范围 |
|---|---|---|
| D4 04:58:54.385 Desktop | 2 / 0 / 0 | 无库、Home 通过。登录、直达 Notes 不适用。无 D5 桌面样本 |
| D4 04:59:45.467 Web | 0 / 1 / 0 | 仅 Notes，父侧 Script 发起 3671.929 ms，早于 ready 4020.439 ms。未记录具体失败子条件 |
| D5 05:21:27.257 Web | 0 / 1 / 0 | 仅 Notes，发起 3809.664 ms，早于 ready 4024.864 ms。旧判据仅 positiveDuration 为假，新判据还缺子目标响应、完成及体证据 |

**桌面。** Electron 44.9.1 / Chromium 152，独立桌面。D4 assets.mjs:11–16,82–92,145–156,247–295 限定 `huhu-app://workbench`，在暖主进程禁缓存重导航。无库、Home 分别 33、35 条 JS/CSS/字体，均为目标 frame 和 loader，200、窗内完成、无缓存或重定向标记、逐体匹配。页面 Resource Timing（RT）总数 0、19，匹配资产均为 0。仅全缺且非空、全部强证明时允许 cdpOnly，两例 complete=true、resourceTimingComplete=false。部分缺失、弱等长或 Web 不适用。

两例入口 JS 逐文件 gzip 9 均 2,018,131 B，原始 CSS 均 695,099 B，入口字体分别 423,684、611,008 B。无库另有操作阶段字体 58,428 B。全窗 CDP 编码量分别 10,065,200、10,194,096 B。RT 三项汇总为 null，空桶的 0 无传输含义。可保留本地协议加载量、主线程解析或编译区间和首次有效操作，不能外推为线上流量或独立冷进程耗时。

**Web。** 两次均为无头 Chromium 158.0.8127.18，Playwright 1.65.0。已获焦、路径和库回查通过，均在 asset-accounting 报 incomplete-loaded-assets，eligible=false，未走完 run.mjs:147–154 的健康检查。各有 63 条入口逐体核准并匹配 RT，含 48 JS、4 CSS、11 字体。JS 原始 8,821,784 B、逐文件 gzip 2,772,110 B、CSS 918,165 B、字体 612,220 B 均为已核准子集。另有 Fetch 404，不能说所有网络请求成功。未归属脚本 1、未匹配 RT 1 可对应同一请求，不能算两次下载。

D4 assets.mjs:213–245 以等长、正 duration 和存活等判断。D5:107–197,235–262,280–339 加入子会话与 Playwright 观测。两轮候选键均为 `8882f5919f6f7a74`，是路径摘要。依 t1hm 对应 awareness-heartbeat Worker，父块 `08734c66be2082c4` 已另计。D5 的 `samples[0].assets.coverage.offDocument[0]` 显示同 frame、空 loader、GET、唯一 Worker 和子目标、目标 ID 与父请求 ID 相同、目标 URL 匹配。Playwright 同一对象有 started、200、finished，无失败、前向重定向来源或 Service Worker 标记。RT 唯一，状态 200，transfer 479 B、encoded/decoded 各 179 B。页面时间轴 start 3821.900、responseEnd 3816.200、duration −5.700、end mark 7084.200 ms。负值解释了 D5 旧条件失败，不能反推 D4 的具体原因，也不证明浏览器内部成因。

子目标 enabled=true 但 events 为空，responseURL=false 表示未证实，parentEnd、child.endMs、bodyMatch 均为 null。D5 不能核准响应体、源码相等或 Worker 耗时。RT 原值可单列，479 B 不替代 CDP 编码量或实际线路字节。事后 liveState=matched 和 Worker RT 条数 0 都不能证明窗内执行或依赖齐全。

## 规范轴 · 新方案的放行条件与反例

1. **身份与重放。** 仅复用同一页面下原有专用 Worker 会话。父请求 ID、targetId、完整同源 URL、Worker 事件、原 Playwright 请求对象和页面 RT 一一对应。按完整事件序列排除双向重定向、重复 URL、失败、缓存或来源不明。D5:163–179 的 Map 按 requestId 覆写，重定向复用 ID 会抹去前跳。第 282–300 行的唯一未消费 RT 也不等于原始 RT 总数唯一。新上下文、阻止 SW、禁用缓存及正 transfer 可相互佐证，缺失事件的默认 false 不能独立证实无缓存。
2. **源码与执行。** 先监听原会话的脚本事件再启用 Debugger，限定原上下文、唯一外部模块脚本、精确 URL 和 scriptId。排除同名 sourceURL 注入、重复解析、脚本替换、目标重建或已关闭。原源码 UTF-8 编码后与构建原字节严格比较，不修剪、不改换行、不补 BOM。只落摘要、长度、判据与错误码。若吻合，可按父请求发起阶段单列一次已加载脚本的原始及离线 gzip 字节，与 CDP 逐体证据分列。t1hm 的 179/149 B 仅为构建参考。模块可解析后因实例化失败而未求值，或窗后才求值，存活探针只证明探针可运行。无独立窗内执行证据，执行字节保留未知。
3. **定窗与不干扰。** 按 trace.mjs:33–68 的文档 CDP 起点、ready、confirmed、end 分桶。Playwright 必须有同次完成记录，且原页面 RT 的 responseEnd 有限、有效且在同页 end mark 内。保留负 duration，不取绝对值、不补零、不跨时钟相加。D5:239–261 在页面打标后才关闭 recording，窗后回调可先于关闭到达。冻结窗内事实，不能只凭 finished 布尔值定窗。不要暂停、补取、重导航、延长尾窗或用事后存活补时间戳。
4. **内存和覆盖。** 结束 trace 仍可能在采 RSS。D5 的 memory.windows.tail.endMs 为 7105.563，memory.windowEndMs 为 9085.753。见 common.mjs:187–235、run.mjs:139–146、hosts.mjs:402–412。须在原采样窗口全部封存后才读源码，否则 Debugger 开销可能进入峰值或稳态。若无法分离，不用该轮作 RSS 对照。子会话无 Network 事件不能排除附着前加载的依赖。未观测依赖、Worker 解析及执行时间、CDP 响应体与编码量、禁用插件独占和共享归属均留空。D5:377–408 的通用 proof 计数不能把单项源码匹配升级为全覆盖。

**结论范围。** 规格轴接受 D4 桌面限定诊断及 Web 已核准子集。规范轴有条件接受窗后源码核对，阻断将其标记为窗内已执行或网络逐体相等。两轮不合并求分位，不推断冷热启动、提速、M3 首次反馈或整轮 INP、六态 60 秒空闲及 RSS 达标。未重采样，未运行验证、服务、浏览器或 Debugger，未读 scratch、测试会话或构建原件。无本单在途任务。仅写本报告。
